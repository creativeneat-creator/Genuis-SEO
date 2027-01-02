import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  Lock,
  MapPin,
  Megaphone,
  Plus,
  RefreshCw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  AlertCenterPanel,
  ClaimCenterPanel,
  DemandLeadCenterPanel,
  OwnerInsightsPanel,
  ProductHubPanel,
  SellerLinkPanel,
  StockIntelligencePanel,
} from './ExplorerManagementPanels';
import type { Lang, SiteRecord, WhatsAdsContextPrefill } from '../../../shared/types';
import {
  EXPLORER_AVAILABILITIES,
  EXPLORER_CATEGORIES,
  EXPLORER_PERSONAL_ADDRESS_PRIVACY,
  EXPLORER_RESOURCE_TYPES,
  EXPLORER_ZONE_ROLES,
  getCountryAdminLabels,
  type ExplorerAddress,
  type ExplorerAvailability,
  type ExplorerConnectorHealth,
  type ExplorerDeliveryZone,
  type ExplorerDemand,
  type ExplorerDemandInsightsSummary,
  type ExplorerModerationCase,
  type ExplorerOutboxItem,
  type ExplorerResource,
  type ExplorerResourceType,
  type ExplorerVisibility,
  type ExplorerZoneRole,
  type ProfileClaim,
} from '../../../shared/explorerContracts';
import { api } from '../../lib/api';

interface ExplorerProfilesViewProps {
  lang: Lang;
  sites: SiteRecord[];
  activeSite?: SiteRecord;
  isAdmin?: boolean;
  initialExplorerId?: string | null;
  onConsumeInitialExplorerId?: () => void;
  onOpenExplorer: (explorerId?: string) => void;
  onOpenWhatsAds?: (ctx?: WhatsAdsContextPrefill) => void;
  onRefresh?: () => void;
}

type MyProfileEntry = {
  resource: ExplorerResource;
  activationPrompts: Array<{ id: string; titleFr: string; titleEn: string; ctaFr: string; ctaEn: string }>;
  confidentLinks: ExplorerResource['linkedSources'];
  uncertainDuplicates: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
};

type EligibleSiteEntry = {
  id: string;
  siteName: string;
  siteUrl: string;
  normalizedDomain?: string;
  assetKind: string;
  countryCode?: string;
  city: string;
  ownershipVerified: boolean;
  tagline: string;
};

type PublishDraft = {
  resourceType: ExplorerResourceType;
  category: string;
  shortDescription: string;
  visibility: ExplorerVisibility;
  consent: boolean;
};

const COUNTRY_OPTIONS = [
  { code: 'BJ', label: 'Bénin (BJ)' },
  { code: 'TG', label: 'Togo (TG)' },
  { code: 'CI', label: 'Côte d’Ivoire (CI)' },
  { code: 'SN', label: 'Sénégal (SN)' },
  { code: 'CM', label: 'Cameroun (CM)' },
  { code: 'FR', label: 'France (FR)' },
  { code: 'CA', label: 'Canada (CA)' },
  { code: 'US', label: 'États-Unis (US)' },
];

const VISIBILITY_LABELS: Record<ExplorerVisibility, { fr: string; en: string }> = {
  public: { fr: 'Publique', en: 'Public' },
  unlisted: { fr: 'Non listée', en: 'Unlisted' },
  private: { fr: 'Privée', en: 'Private' },
};

const AVAILABILITY_LABELS: Record<ExplorerAvailability, { fr: string; en: string }> = {
  available: { fr: 'Disponible', en: 'Available' },
  limited: { fr: 'Disponibilité limitée', en: 'Limited' },
  busy: { fr: 'Occupé', en: 'Busy' },
  unavailable: { fr: 'Indisponible', en: 'Unavailable' },
  out_of_stock: { fr: 'Rupture de stock', en: 'Out of stock' },
  recruited: { fr: 'Recruté', en: 'Recruited' },
  private: { fr: 'Privé', en: 'Private' },
  suspended: { fr: 'Suspendu', en: 'Suspended' },
  on_demand: { fr: 'Sur demande', en: 'On demand' },
};

const ZONE_ROLE_LABELS: Record<ExplorerZoneRole, { fr: string; en: string }> = {
  physical: { fr: 'Localisation physique', en: 'Physical site' },
  delivery: { fr: 'Zone de livraison', en: 'Delivery zone' },
  intervention: { fr: 'Zone d’intervention', en: 'Service area' },
  commercial: { fr: 'Zone commerciale', en: 'Commercial territory' },
  availability: { fr: 'Zone de disponibilité', en: 'Availability zone' },
};

const PRIVACY_LABELS: Record<(typeof EXPLORER_PERSONAL_ADDRESS_PRIVACY)[number], { fr: string; en: string }> = {
  private: { fr: 'Privée (jamais affichée)', en: 'Private (never exposed)' },
  city_only: { fr: 'Ville uniquement', en: 'City only' },
  approx_neighborhood: { fr: 'Quartier / position approximative', en: 'Approximate neighborhood' },
  on_agreement: { fr: 'Communiquée après accord', en: 'Shared after agreement' },
  exact_public: { fr: 'Adresse exacte publique (opt-in)', en: 'Exact public address (opt-in)' },
};

function defaultAddress(countryCode = 'BJ', city = ''): ExplorerAddress {
  return {
    countryCode,
    countryName: '',
    adminLevel1: '',
    adminLevel2: city,
    adminLevel3: '',
    locality: '',
    street: '',
    buildingPlot: '',
    unitDoor: '',
    landmark: '',
    lat: null,
    lng: null,
    addressKind: 'professional',
    personalPrivacyLevel: 'private',
    provenance: 'owner_declared',
  };
}

export const ExplorerProfilesView: React.FC<ExplorerProfilesViewProps> = ({
  lang,
  activeSite,
  isAdmin,
  initialExplorerId,
  onConsumeInitialExplorerId,
  onOpenExplorer,
  onOpenWhatsAds,
  onRefresh,
}) => {
  const isFr = lang === 'fr';
  const [tab, setTab] = useState<
    'profiles' | 'eligible' | 'products' | 'stocks' | 'claims' | 'alerts' | 'demands' | 'insights' | 'sellerLink' | 'admin'
  >('profiles');
  const [stockFocusId, setStockFocusId] = useState<string | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState<number>(0);
  const [claimRejectReasons, setClaimRejectReasons] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [profiles, setProfiles] = useState<MyProfileEntry[]>([]);
  const [eligibleSites, setEligibleSites] = useState<EligibleSiteEntry[]>([]);
  const [watchlistCount, setWatchlistCount] = useState(0);
  const [health, setHealth] = useState<ExplorerConnectorHealth | null>(null);
  const [reconciling, setReconciling] = useState(false);

  const [publishDrafts, setPublishDrafts] = useState<Record<string, PublishDraft>>({});
  const [publishingSiteId, setPublishingSiteId] = useState<string | null>(null);

  // Selected profile editor
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [editorTab, setEditorTab] = useState<'general' | 'address' | 'zones'>('general');
  const [savingEdit, setSavingEdit] = useState(false);
  const [addressWarnings, setAddressWarnings] = useState<string[]>([]);

  const [editTitle, setEditTitle] = useState('');
  const [editShortDesc, setEditShortDesc] = useState('');
  const [editFullDesc, setEditFullDesc] = useState('');
  const [editCategory, setEditCategory] = useState('web_showcase');
  const [editAvailability, setEditAvailability] = useState<ExplorerAvailability>('available');
  const [editPrice, setEditPrice] = useState('');
  const [editCurrency, setEditCurrency] = useState('XOF');
  const [editPhone, setEditPhone] = useState('');
  const [editWhatsapp, setEditWhatsapp] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editServices, setEditServices] = useState('');
  const [editImages, setEditImages] = useState('');
  const [editAddress, setEditAddress] = useState<ExplorerAddress>(() => defaultAddress());
  const [editZones, setEditZones] = useState<ExplorerDeliveryZone[]>([]);

  // New zone draft
  const [newZoneRole, setNewZoneRole] = useState<ExplorerZoneRole>('delivery');
  const [newZoneCountry, setNewZoneCountry] = useState('BJ');
  const [newZoneCity, setNewZoneCity] = useState('');
  const [newZoneDistricts, setNewZoneDistricts] = useState('');
  const [newZoneDelay, setNewZoneDelay] = useState('');
  const [newZoneFee, setNewZoneFee] = useState('');

  // Admin state
  const [adminLoading, setAdminLoading] = useState(false);
  const [adminData, setAdminData] = useState<{
    health: ExplorerConnectorHealth;
    claims: ProfileClaim[];
    moderationCases: ExplorerModerationCase[];
    demands: ExplorerDemand[];
    outbox: ExplorerOutboxItem[];
    dlq: ExplorerOutboxItem[];
    duplicateCandidates: Array<{
      primaryExplorerId: string;
      primaryTitle: string;
      uncertainMatches: Array<{ explorerId: string; namespacedId: string; title: string; reason: string }>;
    }>;
    insights: ExplorerDemandInsightsSummary;
    sponsoredEventsCount: number;
  } | null>(null);

  const loadProfiles = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.getMyExplorerProfiles();
      setProfiles(res.profiles);
      setEligibleSites(res.eligibleSites);
      setWatchlistCount(res.watchlistCount);
      setHealth(res.connectorHealth);
      setPublishDrafts((prev) => {
        const next: Record<string, PublishDraft> = { ...prev };
        for (const site of res.eligibleSites) {
          if (!next[site.id]) {
            next[site.id] = {
              resourceType:
                site.assetKind === 'local_store'
                  ? 'business'
                  : site.assetKind === 'landing_page'
                  ? 'storefront'
                  : 'website',
              category: site.assetKind === 'local_store' ? 'local_business' : 'web_showcase',
              shortDescription:
                site.tagline ||
                (isFr
                  ? `Fiche publique de ${site.siteName} (${site.normalizedDomain || site.siteUrl})`
                  : `Public listing for ${site.siteName} (${site.normalizedDomain || site.siteUrl})`),
              visibility: 'public',
              consent: false,
            };
          }
        }
        return next;
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement des fiches Explorer');
    } finally {
      setLoading(false);
    }
  }, [isFr]);

  const loadAdmin = useCallback(async () => {
    if (!isAdmin) return;
    setAdminLoading(true);
    try {
      const res = await api.getExplorerAdminOverview();
      setAdminData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement administration Explorer');
    } finally {
      setAdminLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadProfiles();
    void api
      .getExplorerAlerts()
      .then((res) => setUnreadAlerts(res.unreadCount))
      .catch(() => {});
  }, [loadProfiles]);

  useEffect(() => {
    if (initialExplorerId && profiles.length > 0) {
      const target = profiles.find((p) => p.resource.explorerId === initialExplorerId);
      if (target) {
        setTab('profiles');
        openEditorFor(target.resource, 'general');
        onConsumeInitialExplorerId?.();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialExplorerId, profiles]);

  useEffect(() => {
    if (tab === 'admin' && isAdmin) {
      void loadAdmin();
    }
  }, [tab, isAdmin, loadAdmin]);

  const openEditorFor = (resource: ExplorerResource, focusTab: 'general' | 'address' | 'zones' = 'general') => {
    setEditingId(resource.explorerId);
    setEditorTab(focusTab);
    setAddressWarnings([]);
    setEditTitle(resource.title);
    setEditShortDesc(resource.shortDescription);
    setEditFullDesc(resource.fullDescription || '');
    setEditCategory(resource.category);
    setEditAvailability(resource.availability);
    setEditPrice(resource.price !== null && resource.price !== undefined ? String(resource.price) : '');
    setEditCurrency(resource.currency || 'XOF');
    setEditPhone(resource.publicContactPhone || '');
    setEditWhatsapp(resource.publicWhatsapp || '');
    setEditEmail(resource.publicContactEmail || '');
    setEditServices((resource.websiteDetails?.services || resource.tags || []).join(', '));
    setEditImages((resource.images || []).join('\n'));
    setEditAddress(
      resource.address
        ? { ...defaultAddress(resource.address.countryCode), ...resource.address }
        : defaultAddress(activeSite?.countryCode || 'BJ', '')
    );
    setEditZones(resource.deliveryZones || []);
    setNewZoneCountry(resource.address?.countryCode || activeSite?.countryCode || 'BJ');
  };

  const handlePublishSite = async (site: EligibleSiteEntry) => {
    const draft = publishDrafts[site.id];
    if (!draft?.consent) {
      setError(
        isFr
          ? 'Veuillez cocher le consentement explicite de publication avant d’indexer ce site.'
          : 'Please check explicit publication consent before indexing this site.'
      );
      return;
    }
    setPublishingSiteId(site.id);
    setError('');
    setNotice('');
    try {
      const res = await api.publishExplorerSite({
        siteId: site.id,
        explicitConsent: true,
        resourceType: draft.resourceType,
        category: draft.category,
        shortDescription: draft.shortDescription.trim(),
        visibility: draft.visibility,
      });
      setNotice(
        isFr
          ? `Fiche universelle publiée (${res.resource.namespacedId}).`
          : `Universal profile published (${res.resource.namespacedId}).`
      );
      await loadProfiles();
      setTab('profiles');
      onRefresh?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur publication Explorer');
    } finally {
      setPublishingSiteId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    setSavingEdit(true);
    setError('');
    setNotice('');
    try {
      const parsedPrice = editPrice.trim() ? Number(editPrice) : null;
      const servicesList = editServices
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length >= 2)
        .slice(0, 20);
      const imagesList = editImages
        .split('\n')
        .map((s) => s.trim())
        .filter((s) => /^https?:\/\//i.test(s) || s.startsWith('/'))
        .slice(0, 10);

      const res = await api.updateExplorerProfile(editingId, {
        title: editTitle.trim(),
        shortDescription: editShortDesc.trim(),
        fullDescription: editFullDesc.trim() || undefined,
        category: editCategory,
        availability: editAvailability,
        price: Number.isFinite(parsedPrice as number) ? parsedPrice : null,
        currency: editCurrency.trim() || 'XOF',
        publicContactPhone: editPhone.trim(),
        publicWhatsapp: editWhatsapp.trim(),
        publicContactEmail: editEmail.trim(),
        images: imagesList,
        services: servicesList,
        tags: servicesList,
        address: editAddress,
        deliveryZones: editZones,
      });
      setAddressWarnings(res.addressWarnings || []);
      setNotice(
        isFr
          ? `Fiche « ${res.resource.title} » enregistrée et synchronisée (${res.sync.status}).`
          : `Profile "${res.resource.title}" saved and synced (${res.sync.status}).`
      );
      await loadProfiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur sauvegarde fiche Explorer');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleAddZone = () => {
    if (!newZoneCity.trim()) return;
    const zone: ExplorerDeliveryZone = {
      id: `zone_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      role: newZoneRole,
      countryCode: newZoneCountry.trim().toUpperCase() || 'BJ',
      city: newZoneCity.trim(),
      districts: newZoneDistricts
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean),
      estimatedDelay: newZoneDelay.trim() || undefined,
      feeAmount: newZoneFee.trim() && Number.isFinite(Number(newZoneFee)) ? Number(newZoneFee) : undefined,
      currency: editCurrency || 'XOF',
    };
    setEditZones((prev) => [...prev, zone]);
    setNewZoneCity('');
    setNewZoneDistricts('');
    setNewZoneDelay('');
    setNewZoneFee('');
  };

  const handleToggleVisibility = async (resource: ExplorerResource) => {
    const nextVis: ExplorerVisibility = resource.visibility === 'public' ? 'private' : 'public';
    try {
      await api.setExplorerVisibility(resource.explorerId, nextVis, nextVis === 'public');
      setNotice(
        isFr
          ? `Visibilité mise à jour : ${VISIBILITY_LABELS[nextVis].fr}`
          : `Visibility updated: ${VISIBILITY_LABELS[nextVis].en}`
      );
      await loadProfiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur changement visibilité');
    }
  };

  const handleDeleteMode = async (explorerId: string, mode: 'unpublish' | 'archive' | 'delete') => {
    if (mode === 'delete' && confirmDeleteId !== explorerId) {
      setConfirmDeleteId(explorerId);
      return;
    }
    try {
      setConfirmDeleteId(null);
      await api.deleteExplorerProfile(explorerId, mode);
      if (editingId === explorerId && mode !== 'unpublish') {
        setEditingId(null);
      }
      setNotice(
        isFr
          ? `Action effectuée (${mode}).`
          : `Action completed (${mode}).`
      );
      await loadProfiles();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur opération Explorer');
    }
  };

  const handleDismissPrompt = async (explorerId: string, promptId: string) => {
    try {
      await api.dismissExplorerPrompt(explorerId, promptId);
      await loadProfiles();
    } catch {
      // ignore non-critical dismiss
    }
  };

  const handleReconcile = async () => {
    setReconciling(true);
    try {
      const res = await api.reconcileExplorerOutbox();
      setHealth(res.health);
      setNotice(
        isFr
          ? `Réconciliation terminée : ${res.succeeded}/${res.processed} événements traités.`
          : `Reconciliation complete: ${res.succeeded}/${res.processed} events processed.`
      );
      if (tab === 'admin') await loadAdmin();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur réconciliation');
    } finally {
      setReconciling(false);
    }
  };

  const handleClaimDecision = async (claimId: string, decision: 'approved' | 'rejected', reason?: string) => {
    try {
      await api.decideExplorerClaim(claimId, decision, reason);
      setNotice(isFr ? `Revendication ${decision === 'approved' ? 'approuvée' : 'rejetée'}.` : `Claim ${decision}.`);
      await Promise.all([loadAdmin(), loadProfiles()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur validation revendication');
    }
  };

  const handleModeration = async (explorerId: string, action: 'approve' | 'suspend' | 'restore', caseId?: string) => {
    try {
      await api.moderateExplorerResource(explorerId, { action, caseId });
      setNotice(isFr ? `Décision de modération appliquée (${action}).` : `Moderation action applied (${action}).`);
      await Promise.all([loadAdmin(), loadProfiles()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur modération');
    }
  };

  const adminLabels = getCountryAdminLabels(editAddress.countryCode);

  return (
    <div className="space-y-6">
      {/* En-tête & Actions principales */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
            {isFr ? 'GENIUS EXPLORER Management Center' : 'GENIUS EXPLORER Management Center'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            {isFr
              ? 'Gérez vos fiches publiques, produits sans boutique, stocks, revendications, alertes, demandes, statistiques et lien vendeur — sans jamais exposer vos audits SEO privés ou mots-clés confidentiels.'
              : 'Manage public profiles, standalone products, stock, claims, alerts, demands, insights, and your seller link — without ever exposing private SEO audits or keywords.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleReconcile}
            disabled={reconciling}
            className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1320] text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${reconciling ? 'animate-spin' : ''}`} />
            <span>{isFr ? 'Réconcilier' : 'Reconcile'}</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenExplorer()}
            className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Compass className="w-4 h-4" />
            <span>{isFr ? 'Ouvrir GENIUS EXPLORER' : 'Open GENIUS EXPLORER'}</span>
          </button>
        </div>
      </div>

      {/* Bandeau de confidentialité & état du connecteur */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <ShieldCheck className="w-5 h-5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              {isFr ? 'Cloisonnement SEO & vie privée actif' : 'SEO Confidentiality & Privacy Isolation Active'}
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
              {isFr
                ? 'Aucune publication automatique : chaque site nécessite votre consentement explicite. Les audits privés, mots-clés stratégiques et coordonnées de domicile restent isolés.'
                : 'No automatic publishing: each site requires explicit opt-in consent. Private audits, keyword strategies, and home addresses stay strictly isolated.'}
            </p>
          </div>
        </div>
        {health && (
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-400 shrink-0 font-mono tabular-nums">
            <span>{health.mode === 'live_remote' ? 'Bridge HMAC actif' : 'Index local autonome'}</span>
            <span aria-hidden="true">·</span>
            <span>{profiles.length} fiche(s)</span>
            <span aria-hidden="true">·</span>
            <span>{watchlistCount} suivi(s)</span>
            <span aria-hidden="true">·</span>
            <span>Outbox {health.outboxPendingCount} / DLQ {health.dlqCount}</span>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-4 py-3 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{error}</span>
          <button type="button" onClick={() => setError('')} className="underline font-medium shrink-0">
            {isFr ? 'Fermer' : 'Dismiss'}
          </button>
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/30 px-4 py-3 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} className="underline font-medium shrink-0">
            {isFr ? 'Fermer' : 'Dismiss'}
          </button>
        </div>
      )}

      {/* Navigation unifiée du Management Center */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            { id: 'profiles', label: isFr ? `Mes fiches (${profiles.length})` : `Profiles (${profiles.length})` },
            { id: 'eligible', label: isFr ? `Sites éligibles (${eligibleSites.length})` : `Eligible sites (${eligibleSites.length})` },
            { id: 'products', label: isFr ? 'Produits' : 'Products' },
            { id: 'stocks', label: isFr ? 'Stocks' : 'Stock' },
            { id: 'claims', label: isFr ? 'Revendications' : 'Claims' },
            { id: 'alerts', label: unreadAlerts > 0 ? (isFr ? `Alertes (${unreadAlerts})` : `Alerts (${unreadAlerts})`) : isFr ? 'Alertes' : 'Alerts' },
            { id: 'demands', label: isFr ? 'Demandes' : 'Demands' },
            { id: 'insights', label: isFr ? 'Statistiques' : 'Insights' },
            { id: 'sellerLink', label: isFr ? 'Lien vendeur' : 'Seller Link' },
            ...(isAdmin ? [{ id: 'admin', label: isFr ? 'Admin' : 'Admin' }] : []),
          ] as Array<{ id: typeof tab; label: string }>
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id
                ? 'bg-teal-600 text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: MES FICHES PUBLIÉES */}
      {tab === 'profiles' && (
        <div className="space-y-4">
          {loading ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
              {isFr ? 'Chargement de vos fiches universelles…' : 'Loading universal profiles…'}
            </div>
          ) : profiles.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center space-y-3">
              <Building2 className="w-8 h-8 text-slate-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isFr ? 'Aucune fiche publiée sur GENIUS EXPLORER' : 'No published profiles on GENIUS EXPLORER yet'}
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {isFr
                    ? 'Autorisez la publication d’un de vos sites GENIUS SEO pour apparaître dans le moteur de découverte, la carte et les opportunités géolocalisées.'
                    : 'Authorize one of your GENIUS SEO sites to appear in the discovery engine, map, and geo-targeted buyer demands.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setTab('eligible')}
                className="min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-xs font-semibold text-white inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>{isFr ? 'Publier un site éligible' : 'Publish an eligible site'}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {profiles.map(({ resource, activationPrompts, uncertainDuplicates }) => {
                const isEditing = editingId === resource.explorerId;
                return (
                  <div
                    key={resource.explorerId}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4"
                  >
                    {/* Header de fiche — métadonnées propres sans pilules */}
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                          {resource.title}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{resource.namespacedId}</span>
                          <span aria-hidden="true">·</span>
                          <span>{resource.category}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              resource.visibility === 'public'
                                ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                : 'text-amber-600 dark:text-amber-400 font-medium'
                            }
                          >
                            {isFr ? VISIBILITY_LABELS[resource.visibility].fr : VISIBILITY_LABELS[resource.visibility].en}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">
                            {isFr ? 'Complétude' : 'Completeness'} {resource.completenessScore}%
                          </span>
                          {resource.deliveryZones.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">{resource.deliveryZones.length} zone(s)</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed max-w-3xl">
                          {resource.shortDescription}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenExplorer(resource.explorerId)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isFr ? 'Voir dans Explorer' : 'View in Explorer'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => (isEditing ? setEditingId(null) : openEditorFor(resource, 'general'))}
                          className="min-h-[36px] px-3 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-xs font-medium hover:bg-slate-800 dark:hover:bg-teal-700"
                        >
                          {isEditing ? (isFr ? 'Fermer l’éditeur' : 'Close editor') : isFr ? 'Modifier la fiche' : 'Edit profile'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleVisibility(resource)}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 inline-flex items-center gap-1.5"
                        >
                          {resource.visibility === 'public' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>
                            {resource.visibility === 'public'
                              ? isFr
                                ? 'Dépublier'
                                : 'Unpublish'
                              : isFr
                              ? 'Rendre publique'
                              : 'Make public'}
                          </span>
                        </button>
                        {onOpenWhatsAds && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWhatsAds({
                                sourceType: 'site',
                                siteId: resource.sourceId,
                                siteName: resource.title,
                                sourceUrl: resource.canonicalUrl,
                                title: resource.title,
                                excerpt: resource.shortDescription,
                              })
                            }
                            className="min-h-[36px] px-3 rounded-lg border border-teal-200 dark:border-teal-800 text-xs font-medium text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/30 inline-flex items-center gap-1.5"
                          >
                            <Megaphone className="w-3.5 h-3.5" />
                            <span>{isFr ? 'Promouvoir sur WhatsAds' : 'Promote on WhatsAds'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Rapprochements incertains interplateformes (jamais fusionnés automatiquement) */}
                    {uncertainDuplicates.length > 0 && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-900/60 bg-amber-50/70 dark:bg-amber-950/20 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold">
                            {isFr
                              ? 'Rapprochement possible détecté (validation requise, aucune fusion automatique) : '
                              : 'Potential cross-platform entity match (validation required, never auto-merged): '}
                          </span>
                          <span>
                            {uncertainDuplicates.map((d) => `${d.title} [${d.namespacedId}]`).join(' · ')}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Sollicitations progressives (Profile Activation Engine, max 2) */}
                    {activationPrompts.length > 0 && !isEditing && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        {activationPrompts.slice(0, 2).map((prompt) => (
                          <div
                            key={prompt.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3 flex items-center justify-between gap-3"
                          >
                            <p className="text-xs text-slate-700 dark:text-slate-300">
                              {isFr ? prompt.titleFr : prompt.titleEn}
                            </p>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  openEditorFor(
                                    resource,
                                    prompt.id.includes('location')
                                      ? 'address'
                                      : prompt.id.includes('delivery')
                                      ? 'zones'
                                      : 'general'
                                  )
                                }
                                className="min-h-[32px] px-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-medium whitespace-nowrap"
                              >
                                {isFr ? prompt.ctaFr : prompt.ctaEn}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDismissPrompt(resource.explorerId, prompt.id)}
                                className="min-h-[32px] px-2 rounded-lg text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                              >
                                {isFr ? 'Masquer' : 'Dismiss'}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Éditeur complet structuré */}
                    {isEditing && (
                      <form onSubmit={handleSaveEdit} className="border-t border-slate-200 dark:border-slate-800 pt-4 space-y-4">
                        <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                          <button
                            type="button"
                            onClick={() => setEditorTab('general')}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium ${
                              editorTab === 'general'
                                ? 'bg-slate-900 text-white dark:bg-teal-600'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {isFr ? '1. Informations publiques' : '1. Public Info'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditorTab('address')}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                              editorTab === 'address'
                                ? 'bg-slate-900 text-white dark:bg-teal-600'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            <span>{isFr ? '2. Adresse structurée (11 champs)' : '2. Structured Address (11 fields)'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditorTab('zones')}
                            className={`min-h-[34px] px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
                              editorTab === 'zones'
                                ? 'bg-slate-900 text-white dark:bg-teal-600'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>{isFr ? `3. Zones desservies (${editZones.length})` : `3. Delivery & Service Areas (${editZones.length})`}</span>
                          </button>
                        </div>

                        {editorTab === 'general' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Nom public / Titre' : 'Public Title'}
                              </label>
                              <input
                                value={editTitle}
                                onChange={(e) => setEditTitle(e.target.value)}
                                required
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Catégorie Explorer' : 'Explorer Category'}
                              </label>
                              <select
                                value={editCategory}
                                onChange={(e) => setEditCategory(e.target.value)}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              >
                                {EXPLORER_CATEGORIES.map((c) => (
                                  <option key={c} value={c}>
                                    {c}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Description courte (résultats de recherche)' : 'Short Description'}
                              </label>
                              <input
                                value={editShortDesc}
                                onChange={(e) => setEditShortDesc(e.target.value)}
                                required
                                maxLength={380}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Description détaillée' : 'Detailed Description'}
                              </label>
                              <textarea
                                rows={3}
                                value={editFullDesc}
                                onChange={(e) => setEditFullDesc(e.target.value)}
                                className="w-full p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Disponibilité' : 'Availability'}
                              </label>
                              <select
                                value={editAvailability}
                                onChange={(e) => setEditAvailability(e.target.value as ExplorerAvailability)}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              >
                                {EXPLORER_AVAILABILITIES.map((av) => (
                                  <option key={av} value={av}>
                                    {isFr ? AVAILABILITY_LABELS[av].fr : AVAILABILITY_LABELS[av].en}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  {isFr ? 'Tarif indicatif' : 'Indicative Price'}
                                </label>
                                <input
                                  type="number"
                                  min="0"
                                  value={editPrice}
                                  onChange={(e) => setEditPrice(e.target.value)}
                                  placeholder="Optionnel"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white tabular-nums"
                                />
                              </div>
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  {isFr ? 'Devise' : 'Currency'}
                                </label>
                                <input
                                  value={editCurrency}
                                  onChange={(e) => setEditCurrency(e.target.value.toUpperCase())}
                                  maxLength={8}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'WhatsApp professionnel public' : 'Public WhatsApp'}
                              </label>
                              <input
                                value={editWhatsapp}
                                onChange={(e) => setEditWhatsapp(e.target.value)}
                                placeholder="+229 ..."
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Téléphone professionnel public' : 'Public Phone'}
                              </label>
                              <input
                                value={editPhone}
                                onChange={(e) => setEditPhone(e.target.value)}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Email professionnel public' : 'Public Contact Email'}
                              </label>
                              <input
                                type="email"
                                value={editEmail}
                                onChange={(e) => setEditEmail(e.target.value)}
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'Services & mots-clés publics (virgules)' : 'Public Services & Tags (comma-separated)'}
                              </label>
                              <input
                                value={editServices}
                                onChange={(e) => setEditServices(e.target.value)}
                                placeholder="SEO local, Audit, Création WordPress"
                                className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                {isFr ? 'URLs d’images publiques (1 par ligne, https://)' : 'Public Image URLs (1 per line, https://)'}
                              </label>
                              <textarea
                                rows={2}
                                value={editImages}
                                onChange={(e) => setEditImages(e.target.value)}
                                className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                              />
                            </div>
                          </div>
                        )}

                        {editorTab === 'address' && (
                          <div className="space-y-4">
                            {/* Séparation explicite Adresse professionnelle / Adresse personnelle */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800">
                              <div className="space-y-2">
                                <span className="block text-xs font-semibold text-slate-900 dark:text-white">
                                  {isFr ? 'Type d’adresse (§19)' : 'Address Classification (§19)'}
                                </span>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => setEditAddress((a) => ({ ...a, addressKind: 'professional' }))}
                                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                                      editAddress.addressKind === 'professional'
                                        ? 'border-teal-600 bg-teal-600 text-white'
                                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {isFr ? 'Adresse professionnelle' : 'Professional Address'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditAddress((a) => ({
                                        ...a,
                                        addressKind: 'personal',
                                        personalPrivacyLevel:
                                          a.personalPrivacyLevel === 'exact_public' ? 'private' : a.personalPrivacyLevel,
                                      }))
                                    }
                                    className={`min-h-[36px] px-3 rounded-lg text-xs font-medium border ${
                                      editAddress.addressKind === 'personal'
                                        ? 'border-amber-600 bg-amber-600 text-white'
                                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                    }`}
                                  >
                                    {isFr ? 'Adresse personnelle / domicile' : 'Personal / Home Address'}
                                  </button>
                                </div>
                              </div>

                              {editAddress.addressKind === 'personal' && (
                                <div className="space-y-1.5">
                                  <label className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                                    <Lock className="w-3.5 h-3.5" />
                                    <span>{isFr ? 'Visibilité de l’adresse personnelle (privée par défaut)' : 'Home Address Privacy (Private by Default)'}</span>
                                  </label>
                                  <select
                                    value={editAddress.personalPrivacyLevel}
                                    onChange={(e) =>
                                      setEditAddress((a) => ({
                                        ...a,
                                        personalPrivacyLevel: e.target.value as ExplorerAddress['personalPrivacyLevel'],
                                      }))
                                    }
                                    className="w-full min-h-[36px] px-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                  >
                                    {EXPLORER_PERSONAL_ADDRESS_PRIVACY.map((lvl) => (
                                      <option key={lvl} value={lvl}>
                                        {isFr ? PRIVACY_LABELS[lvl].fr : PRIVACY_LABELS[lvl].en}
                                      </option>
                                    ))}
                                  </select>
                                </div>
                              )}
                            </div>

                            {addressWarnings.length > 0 && (
                              <div className="rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-800 dark:text-amber-200">
                                {addressWarnings.join(' · ')}
                              </div>
                            )}

                            {/* 11 champs structurés adaptatifs par pays */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  1. {isFr ? 'Pays' : 'Country'}
                                </label>
                                <select
                                  value={editAddress.countryCode}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, countryCode: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                >
                                  {COUNTRY_OPTIONS.map((c) => (
                                    <option key={c.code} value={c.code}>
                                      {c.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  2. {isFr ? adminLabels.level1Fr : adminLabels.level1En}
                                </label>
                                <input
                                  value={editAddress.adminLevel1 || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, adminLevel1: e.target.value }))}
                                  list={`presets-lvl1-${editAddress.countryCode}`}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                                {adminLabels.presetsLevel1 && (
                                  <datalist id={`presets-lvl1-${editAddress.countryCode}`}>
                                    {adminLabels.presetsLevel1.map((opt) => (
                                      <option key={opt} value={opt} />
                                    ))}
                                  </datalist>
                                )}
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  3. {isFr ? adminLabels.level2Fr : adminLabels.level2En}
                                </label>
                                <input
                                  value={editAddress.adminLevel2 || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, adminLevel2: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  4. {isFr ? adminLabels.level3Fr : adminLabels.level3En}
                                </label>
                                <input
                                  value={editAddress.adminLevel3 || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, adminLevel3: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  5. {isFr ? adminLabels.localityFr : adminLabels.localityEn}
                                </label>
                                <input
                                  value={editAddress.locality || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, locality: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  6. {isFr ? 'Rue ou avenue' : 'Street or avenue'}
                                </label>
                                <input
                                  value={editAddress.street || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, street: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  7. {isFr ? adminLabels.plotFr : adminLabels.plotEn}
                                </label>
                                <input
                                  value={editAddress.buildingPlot || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, buildingPlot: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  8. {isFr ? 'Porte, appartement ou étage' : 'Unit, suite or floor'}
                                </label>
                                <input
                                  value={editAddress.unitDoor || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, unitDoor: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  9. {isFr ? 'Repère de proximité' : 'Nearby landmark'}
                                </label>
                                <input
                                  value={editAddress.landmark || ''}
                                  onChange={(e) => setEditAddress((a) => ({ ...a, landmark: e.target.value }))}
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  10. Latitude (-90 à 90)
                                </label>
                                <input
                                  type="number"
                                  step="0.0001"
                                  value={editAddress.lat ?? ''}
                                  onChange={(e) =>
                                    setEditAddress((a) => ({
                                      ...a,
                                      lat: e.target.value === '' ? null : Number(e.target.value),
                                    }))
                                  }
                                  placeholder="ex: 6.3703"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                                />
                              </div>

                              <div>
                                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                                  11. Longitude (-180 à 180)
                                </label>
                                <input
                                  type="number"
                                  step="0.0001"
                                  value={editAddress.lng ?? ''}
                                  onChange={(e) =>
                                    setEditAddress((a) => ({
                                      ...a,
                                      lng: e.target.value === '' ? null : Number(e.target.value),
                                    }))
                                  }
                                  placeholder="ex: 2.3912"
                                  className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono tabular-nums text-slate-900 dark:text-white"
                                />
                              </div>
                            </div>
                          </div>
                        )}

                        {editorTab === 'zones' && (
                          <div className="space-y-4">
                            <p className="text-xs text-slate-600 dark:text-slate-400">
                              {isFr
                                ? 'Distinguez votre adresse physique des zones où vous livrez ou intervenez réellement. Seules ces zones recevront les alertes de demande correspondantes.'
                                : 'Separate your physical address from where you genuinely deliver or operate. Only declared zones trigger buyer demand alerts.'}
                            </p>

                            {editZones.length > 0 && (
                              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800">
                                {editZones.map((z) => (
                                  <div key={z.id} className="p-3 flex items-center justify-between gap-3 text-xs">
                                    <div className="min-w-0">
                                      <span className="font-semibold text-slate-900 dark:text-white">
                                        {z.city || z.adminLevel1 || z.countryCode} ({z.countryCode})
                                      </span>
                                      <span className="text-slate-500 dark:text-slate-400 ml-2">
                                        {isFr ? ZONE_ROLE_LABELS[z.role].fr : ZONE_ROLE_LABELS[z.role].en}
                                        {z.districts && z.districts.length > 0 ? ` · ${z.districts.join(', ')}` : ''}
                                        {z.estimatedDelay ? ` · ${z.estimatedDelay}` : ''}
                                        {typeof z.feeAmount === 'number' ? ` · ${z.feeAmount} ${z.currency || 'XOF'}` : ''}
                                      </span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setEditZones((prev) => prev.filter((item) => item.id !== z.id))}
                                      className="text-rose-600 dark:text-rose-400 hover:underline shrink-0"
                                    >
                                      {isFr ? 'Retirer' : 'Remove'}
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                              <select
                                value={newZoneRole}
                                onChange={(e) => setNewZoneRole(e.target.value as ExplorerZoneRole)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              >
                                {EXPLORER_ZONE_ROLES.map((r) => (
                                  <option key={r} value={r}>
                                    {isFr ? ZONE_ROLE_LABELS[r].fr : ZONE_ROLE_LABELS[r].en}
                                  </option>
                                ))}
                              </select>
                              <input
                                value={newZoneCountry}
                                onChange={(e) => setNewZoneCountry(e.target.value.toUpperCase())}
                                placeholder="Pays (ex: BJ)"
                                maxLength={4}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                              <input
                                value={newZoneCity}
                                onChange={(e) => setNewZoneCity(e.target.value)}
                                placeholder={isFr ? 'Ville (ex: Porto-Novo)' : 'City'}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                              <input
                                value={newZoneDistricts}
                                onChange={(e) => setNewZoneDistricts(e.target.value)}
                                placeholder={isFr ? 'Quartiers (virgules)' : 'Districts (comma)'}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                              <input
                                value={newZoneDelay}
                                onChange={(e) => setNewZoneDelay(e.target.value)}
                                placeholder={isFr ? 'Délai (ex: 24h)' : 'ETA (e.g. 24h)'}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                              />
                              <div className="flex gap-1.5">
                                <input
                                  type="number"
                                  value={newZoneFee}
                                  onChange={(e) => setNewZoneFee(e.target.value)}
                                  placeholder={isFr ? 'Frais' : 'Fee'}
                                  className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white tabular-nums"
                                />
                                <button
                                  type="button"
                                  onClick={handleAddZone}
                                  className="min-h-[36px] px-3 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium shrink-0"
                                >
                                  {isFr ? 'Ajouter' : 'Add'}
                                </button>
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleDeleteMode(resource.explorerId, 'archive')}
                              className="min-h-[36px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {isFr ? 'Archiver' : 'Archive'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMode(resource.explorerId, 'delete')}
                              className={`min-h-[36px] px-3 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer ${
                                confirmDeleteId === resource.explorerId
                                  ? 'border-rose-600 bg-rose-600 text-white font-semibold'
                                  : 'border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>
                                {confirmDeleteId === resource.explorerId
                                  ? isFr
                                    ? 'Confirmer ?'
                                    : 'Confirm?'
                                  : isFr
                                  ? 'Supprimer de l’index'
                                  : 'Remove from index'}
                              </span>
                            </button>
                            {confirmDeleteId === resource.explorerId && (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer"
                              >
                                {isFr ? 'Annuler' : 'Cancel'}
                              </button>
                            )}
                          </div>
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="min-h-[38px] px-4 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>{savingEdit ? '…' : isFr ? 'Enregistrer et synchroniser' : 'Save & sync'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SITES ÉLIGIBLES */}
      {tab === 'eligible' && (
        <div className="space-y-4">
          {eligibleSites.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
              {isFr
                ? 'Tous vos sites actifs sont déjà indexés sur GENIUS EXPLORER ou aucun site n’est encore créé.'
                : 'All active sites are already published to GENIUS EXPLORER, or no site exists yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {eligibleSites.map((site) => {
                const draft = publishDrafts[site.id] || {
                  resourceType: 'website',
                  category: 'web_showcase',
                  shortDescription: site.tagline || site.siteName,
                  visibility: 'public',
                  consent: false,
                };
                const busy = publishingSiteId === site.id;
                return (
                  <div
                    key={site.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-white truncate">{site.siteName}</h3>
                        <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                          {site.ownershipVerified
                            ? isFr
                              ? 'Propriété vérifiée'
                              : 'Verified'
                            : isFr
                            ? 'Standard'
                            : 'Standard'}
                        </span>
                      </div>
                      <p className="text-xs font-mono text-slate-500 dark:text-slate-400 truncate">
                        {site.siteUrl} · {site.city || site.countryCode || 'Global'}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {isFr ? 'Type de fiche GUPE' : 'GUPE Profile Type'}
                        </label>
                        <select
                          value={draft.resourceType}
                          onChange={(e) =>
                            setPublishDrafts((p) => ({
                              ...p,
                              [site.id]: { ...draft, resourceType: e.target.value as ExplorerResourceType },
                            }))
                          }
                          className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        >
                          {EXPLORER_RESOURCE_TYPES.filter((rt) =>
                            ['website', 'business', 'storefront', 'local_page', 'service'].includes(rt)
                          ).map((rt) => (
                            <option key={rt} value={rt}>
                              {rt}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          {isFr ? 'Catégorie' : 'Category'}
                        </label>
                        <select
                          value={draft.category}
                          onChange={(e) =>
                            setPublishDrafts((p) => ({
                              ...p,
                              [site.id]: { ...draft, category: e.target.value },
                            }))
                          }
                          className="w-full min-h-[36px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                        >
                          {EXPLORER_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                        {isFr ? 'Description publique autorisée' : 'Authorized public summary'}
                      </label>
                      <textarea
                        rows={2}
                        value={draft.shortDescription}
                        onChange={(e) =>
                          setPublishDrafts((p) => ({
                            ...p,
                            [site.id]: { ...draft, shortDescription: e.target.value },
                          }))
                        }
                        className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                      />
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.consent}
                        onChange={(e) =>
                          setPublishDrafts((p) => ({
                            ...p,
                            [site.id]: { ...draft, consent: e.target.checked },
                          }))
                        }
                        className="mt-0.5 rounded border-slate-300"
                      />
                      <span>
                        {isFr
                          ? 'J’autorise la publication des informations publiques ci-dessus dans GENIUS EXPLORER (mes audits, mots-clés et données client privées restent strictement exclus).'
                          : 'I authorize publishing the public fields above to GENIUS EXPLORER (private audits, keywords, and client data remain strictly excluded).'}
                      </span>
                    </label>

                    <button
                      type="button"
                      disabled={!draft.consent || busy}
                      onClick={() => handlePublishSite(site)}
                      className="w-full min-h-[40px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-50"
                    >
                      {busy
                        ? isFr
                          ? 'Publication…'
                          : 'Publishing…'
                        : isFr
                        ? 'Publier sur GENIUS EXPLORER'
                        : 'Publish to GENIUS EXPLORER'}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GOUVERNANCE ADMIN EXPLORER */}
      {tab === 'admin' && isAdmin && (
        <div className="space-y-6">
          {adminLoading || !adminData ? (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-8 text-center text-xs text-slate-500">
              {isFr ? 'Chargement de la gouvernance Explorer…' : 'Loading Explorer governance…'}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
                {[
                  {
                    label: isFr ? 'Revendications' : 'Claims',
                    val: adminData.claims.filter((c) => c.status === 'pending' || c.status === 'appealed').length,
                  },
                  { label: isFr ? 'Modération ouverte' : 'Open Reports', val: adminData.moderationCases.filter((m) => m.status === 'open').length },
                  { label: isFr ? 'Doublons à valider' : 'Duplicate Checks', val: adminData.duplicateCandidates.length },
                  { label: isFr ? 'Demandes 0 résultat' : 'Zero-Result Demands', val: adminData.demands.length },
                  { label: isFr ? 'Outbox / DLQ' : 'Outbox / DLQ', val: `${adminData.outbox.length}/${adminData.dlq.length}` },
                  { label: isFr ? 'Évts Sponsorisés' : 'Sponsored Events', val: adminData.sponsoredEventsCount },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-3.5"
                  >
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{kpi.label}</p>
                    <p className="text-lg font-mono font-semibold tabular-nums text-slate-900 dark:text-white mt-1">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              {/* Revendications de fiches */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {isFr ? 'Revendications de propriété (Anti-usurpation)' : 'Profile Ownership Claims'}
                </h2>
                {adminData.claims.length === 0 ? (
                  <p className="text-xs text-slate-500">{isFr ? 'Aucune revendication en attente.' : 'No claims submitted yet.'}</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminData.claims.map((c) => (
                      <div key={c.claimId} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {c.namespacedId} · {c.claimantEmail}
                          </p>
                          <p className="text-slate-500">
                            Méthode : {c.verificationMethod} · Statut : {c.status} · {c.evidenceNote}
                          </p>
                        </div>
                        {(c.status === 'pending' || c.status === 'appealed') && (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <input
                              value={claimRejectReasons[c.claimId] || ''}
                              onChange={(e) =>
                                setClaimRejectReasons((p) => ({ ...p, [c.claimId]: e.target.value }))
                              }
                              placeholder={isFr ? 'Motif si rejet…' : 'Rejection reason…'}
                              className="h-8 w-40 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handleClaimDecision(c.claimId, 'approved')}
                              className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium cursor-pointer"
                            >
                              {isFr ? 'Approuver' : 'Approve'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleClaimDecision(c.claimId, 'rejected', claimRejectReasons[c.claimId])
                              }
                              className="min-h-[34px] px-3 rounded-lg border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-medium cursor-pointer"
                            >
                              {isFr ? 'Rejeter' : 'Reject'}
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Modération & signalements */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-amber-600" />
                  <span>{isFr ? 'Dossiers de modération & abus' : 'Moderation & Abuse Queue'}</span>
                </h2>
                {adminData.moderationCases.length === 0 ? (
                  <p className="text-xs text-slate-500">{isFr ? 'Aucun dossier de modération.' : 'No moderation cases.'}</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adminData.moderationCases.map((m) => (
                      <div key={m.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                        <div className="min-w-0 space-y-0.5">
                          <p className="font-semibold text-slate-900 dark:text-white">
                            {m.namespacedId} · {m.explorerId} · {m.reason}
                          </p>
                          <p className="text-slate-500">
                            Statut : {m.status} · {m.notes || '—'}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleModeration(m.explorerId, 'suspend', m.id)}
                            className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium"
                          >
                            {isFr ? 'Suspendre' : 'Suspend'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleModeration(m.explorerId, 'restore', m.id)}
                            className="min-h-[34px] px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-medium"
                          >
                            {isFr ? 'Restaurer' : 'Restore'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Doublons potentiels + Demandes récentes */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <Globe className="w-4 h-4 text-teal-600" />
                    <span>{isFr ? 'Rapprochements à valider (non auto-fusionnés)' : 'Duplicate Candidates'}</span>
                  </h2>
                  {adminData.duplicateCandidates.length === 0 ? (
                    <p className="text-xs text-slate-500">{isFr ? 'Aucun doublon ambigu détecté.' : 'No ambiguous duplicates.'}</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {adminData.duplicateCandidates.map((d) => (
                        <div key={d.primaryExplorerId} className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/50">
                          <p className="font-semibold text-slate-900 dark:text-white">{d.primaryTitle}</p>
                          <p className="text-slate-500 mt-0.5">
                            Candidats : {d.uncertainMatches.map((m) => `${m.title} (${m.reason})`).join(' · ')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-5 space-y-3">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-teal-600" />
                    <span>{isFr ? 'Dernières demandes sans résultat' : 'Recent Zero-Result Demands'}</span>
                  </h2>
                  {adminData.demands.length === 0 ? (
                    <p className="text-xs text-slate-500">{isFr ? 'Aucune demande enregistrée.' : 'No demands recorded yet.'}</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {adminData.demands.slice(0, 6).map((dem) => (
                        <div key={dem.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{dem.queryText}</p>
                            <p className="text-slate-500">
                              {dem.city || dem.countryCode || 'Global'} · {dem.matchedNamespacedIds.length} notifié(s)
                            </p>
                          </div>
                          <span className="font-mono text-[11px] text-slate-500 shrink-0">{dem.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'products' && (
        <ProductHubPanel
          isFr={isFr}
          products={profiles.filter((p) => p.resource.resourceType === 'product').map((p) => p.resource)}
          onCreated={loadProfiles}
          onOpenStock={(id) => {
            setStockFocusId(id);
            setTab('stocks');
          }}
          onOpenExplorer={onOpenExplorer}
          onNotify={setNotice}
          onError={setError}
        />
      )}

      {tab === 'stocks' && (
        <StockIntelligencePanel
          isFr={isFr}
          products={profiles.filter((p) => p.resource.resourceType === 'product').map((p) => p.resource)}
          initialProductId={stockFocusId}
          onRefreshProfiles={loadProfiles}
          onNotify={setNotice}
          onError={setError}
        />
      )}

      {tab === 'claims' && (
        <ClaimCenterPanel
          isFr={isFr}
          onNotify={setNotice}
          onError={setError}
        />
      )}

      {tab === 'alerts' && (
        <AlertCenterPanel
          isFr={isFr}
          onNotify={setNotice}
          onError={setError}
          onUnreadChange={setUnreadAlerts}
        />
      )}

      {tab === 'demands' && (
        <DemandLeadCenterPanel
          isFr={isFr}
          onNotify={setNotice}
          onError={setError}
        />
      )}

      {tab === 'insights' && (
        <OwnerInsightsPanel isFr={isFr} onError={setError} />
      )}

      {tab === 'sellerLink' && (
        <SellerLinkPanel
          isFr={isFr}
          onNotify={setNotice}
          onError={setError}
        />
      )}
    </div>
  );
};
