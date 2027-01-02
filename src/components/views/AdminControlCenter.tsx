import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  Database,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Layers,
  LayoutDashboard,
  Palette,
  Plug,
  Plus,
  Puzzle,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  ShieldCheck,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAuditEntry,
  BrandDisplayMode,
  CreditPackConfig,
  CreditTransaction,
  GeneralSettingsConfig,
  InfrastructureMetrics,
  Lang,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  Organization,
  PaidServiceConfig,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  PlanFeatureCatalogItem,
  DynamicPricingMatrixConfig,
  PublicPageRecord,
  PublicPageSection,
  PublicPageSlug,
  SiteIdentityConfig,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { getBrandDisplayFlags, resolveBrandDisplayMode, resolveBrandAssetUrl } from '../../lib/branding';
import { compressImageInBrowser, formatBytes } from '../../lib/mediaCompression';
import { formatMoneyConverted, WORLD_CURRENCIES, WORLD_LANGUAGES } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';
import { useNotifications } from '../../lib/notifications';
import { BrandLogo } from '../BrandLogo';
import { AdminInfraView } from './AdminInfraView';
import { AdminLifecyclePanel } from './AdminLifecyclePanel';
import { AdminUsersPanel } from './AdminUsersPanel';
import { AdminSupabaseView } from '../admin/AdminSupabaseView';
import { AdminServersEnvView } from '../admin/AdminServersEnvView';
import { AdminSecurityOtpView } from '../admin/AdminSecurityOtpView';
import type { TestAccountsAvailability } from '../../../shared/types';

type AdminTab = 'overview' | 'users' | 'identity' | 'settings' | 'pages' | 'sites' | 'billing' | 'supabase' | 'servers' | 'security' | 'wp_plugin' | 'browser_ext';

const VALID_ADMIN_TABS: AdminTab[] = [
  'overview',
  'users',
  'identity',
  'settings',
  'pages',
  'sites',
  'billing',
  'supabase',
  'servers',
  'security',
  'wp_plugin',
  'browser_ext',
];
const ADMIN_TAB_STORAGE_KEY = 'gseo_admin_tab';

function readInitialAdminTab(): AdminTab {
  try {
    const fromUrl = new URLSearchParams(window.location.search).get('adminTab') as AdminTab | null;
    if (fromUrl && VALID_ADMIN_TABS.includes(fromUrl)) return fromUrl;
    const fromStorage = sessionStorage.getItem(ADMIN_TAB_STORAGE_KEY) as AdminTab | null;
    if (fromStorage && VALID_ADMIN_TABS.includes(fromStorage)) return fromStorage;
  } catch {
    // ignore storage/history errors
  }
  return 'overview';
}

interface AdminControlCenterProps {
  lang: Lang;
  sites: SiteRecord[];
  activeSite?: SiteRecord;
  organization: Organization;
  infra: InfrastructureMetrics;
  plans: PlanConfig[];
  creditPacks?: CreditPackConfig[];
  paidServices?: PaidServiceConfig[];
  pricingMatrix?: DynamicPricingMatrixConfig;
  planFeatureCatalog?: PlanFeatureCatalogItem[];
  featureFlags: Record<string, boolean>;
  creditTransactions: CreditTransaction[];
  paymentTransactions: PaymentTransactionRecord[];
  adminAuditLogs: AdminAuditEntry[];
  adaptersStatus: {
    identity: string;
    whatsads: boolean;
    geniis: boolean;
    planSitesQuota: { allowed: boolean; limit: number };
    analyticsSources: Array<{ id: string; label: string; connected: boolean }>;
  };
  managedUsers: ManagedUserRecord[];
  siteIdentity?: SiteIdentityConfig;
  generalSettings?: GeneralSettingsConfig;
  publicPages?: PublicPageRecord[];
  onRefresh: () => void;
  onIdentityUpdated: (identity: SiteIdentityConfig) => void;
  onSettingsUpdated: (settings: GeneralSettingsConfig) => void;
  onPagesUpdated: (pages: PublicPageRecord[]) => void;
  onOpenPublicPage: (slug: PublicPageSlug) => void;
  onOpenWordPressPage?: () => void;
  onOpenExtensionPage?: () => void;
  onArchiveSite?: (siteId: string) => Promise<void>;
  controlledTab?: AdminTab | 'extensions';
  onOpenAccountCockpit?: (userId: string) => void;
  onInspectSite?: (siteId: string) => void;
  autoOpenNewUserToken?: number;
  currentActorEmail?: string;
  onTestAccountsUpdated?: (availability?: TestAccountsAvailability) => void;
}

const ROLE_LABELS: Record<ManagedUserRole, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
  agency: 'Agence (Marque Blanche)',
  editor: 'Utilisateur / Éditeur',
  analyst: 'Analyste',
  viewer: 'Lecteur',
};

const STATUS_LABELS: Record<ManagedUserStatus, string> = {
  active: 'Actif',
  invited: 'Invité',
  suspended: 'Suspendu',
};

const PAGE_LABELS: Record<PublicPageSlug, string> = {
  about: 'À propos',
  privacy: 'Politique de confidentialité',
  legal: 'Mentions légales',
  terms: 'Conditions d’utilisation',
};

function isForbiddenBase64Url(value: string): boolean {
  const s = value.trim().toLowerCase();
  return s.startsWith('data:') || s.includes(';base64,');
}

export const AdminControlCenter: React.FC<AdminControlCenterProps> = ({
  lang,
  sites,
  activeSite,
  organization,
  infra,
  plans,
  creditPacks,
  paidServices,
  pricingMatrix,
  planFeatureCatalog,
  featureFlags,
  creditTransactions,
  paymentTransactions,
  adminAuditLogs,
  adaptersStatus,
  managedUsers,
  siteIdentity,
  generalSettings,
  publicPages = [],
  onRefresh,
  onIdentityUpdated,
  onSettingsUpdated,
  onPagesUpdated,
  onOpenPublicPage,
  onOpenWordPressPage,
  onOpenExtensionPage,
  onArchiveSite,
  controlledTab,
  onOpenAccountCockpit,
  onInspectSite,
  autoOpenNewUserToken = 0,
  currentActorEmail,
  onTestAccountsUpdated,
}) => {
  const { currency: localeCurrency, setLanguage: setLocaleLanguage, setCurrency: setLocaleCurrency } = useLocale();
  const [extSubTab, setExtSubTab] = useState<'wp_plugin' | 'browser_ext'>('wp_plugin');
  const [tab, setTab] = useState<AdminTab>(() => {
    if (controlledTab === 'extensions') return 'wp_plugin';
    return controlledTab || readInitialAdminTab();
  });

  useEffect(() => {
    if (!controlledTab) return;
    if (controlledTab === 'extensions') {
      setTab(extSubTab);
    } else {
      setTab(controlledTab);
    }
  }, [controlledTab, extSubTab]);

  useEffect(() => {
    if (controlledTab) return;
    try {
      sessionStorage.setItem(ADMIN_TAB_STORAGE_KEY, tab);
      const params = new URLSearchParams(window.location.search);
      if (params.get('adminTab') !== tab) {
        params.set('adminTab', tab);
        window.history.replaceState({}, document.title, `${window.location.pathname}?${params.toString()}`);
      }
    } catch {
      // ignore storage/history errors
    }
  }, [controlledTab, tab]);
  const { notifyOk, notifyLegacy } = useNotifications();
  const [identitySaveMsg, setIdentitySaveMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [brandModeSaving, setBrandModeSaving] = useState(false);

  const flash = (text: string, ok = true) => {
    notifyOk(text, ok, { category: 'admin', scope: 'admin' });
  };

  // Users CRUD state
  const [users, setUsers] = useState<ManagedUserRecord[]>(managedUsers);
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | ManagedUserRole>('all');
  const [editingUser, setEditingUser] = useState<Partial<ManagedUserRecord> | null>(null);
  const [savingUser, setSavingUser] = useState(false);

  useEffect(() => {
    setUsers(managedUsers);
  }, [managedUsers]);

  // Identity state
  const [identityDraft, setIdentityDraft] = useState<SiteIdentityConfig | null>(siteIdentity || null);
  const [savingIdentity, setSavingIdentity] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<'logo_light' | 'logo_dark' | 'favicon' | null>(null);
  const [assetSavings, setAssetSavings] = useState<Partial<Record<'logo_light' | 'logo_dark' | 'favicon', string>>>({});
  const [b2RecoveryOpen, setB2RecoveryOpen] = useState(false);
  const [b2RecoveryLoading, setB2RecoveryLoading] = useState(false);
  const [b2RecoveryAttaching, setB2RecoveryAttaching] = useState<string | null>(null);
  const [b2RecoveryBucket, setB2RecoveryBucket] = useState<string>('');
  const [b2RecoveryError, setB2RecoveryError] = useState<string | null>(null);
  const [b2RecoveryObjects, setB2RecoveryObjects] = useState<
    Array<{
      bucket: string;
      key: string;
      filename: string;
      sizeBytes: number;
      lastModified?: string;
      suggestedField: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl';
      mimeType: string;
      publicUrl?: string;
    }>
  >([]);
  const lastSyncedIdentityRef = useRef<string>(siteIdentity ? JSON.stringify(siteIdentity) : '');
  useEffect(() => {
    if (!siteIdentity) return;
    const serialized = JSON.stringify(siteIdentity);
    setIdentityDraft((prev) => {
      if (!prev) {
        lastSyncedIdentityRef.current = serialized;
        return siteIdentity;
      }
      const isDirty = lastSyncedIdentityRef.current !== '' && JSON.stringify(prev) !== lastSyncedIdentityRef.current;
      if (isDirty) return prev;
      if (serialized !== lastSyncedIdentityRef.current) {
        lastSyncedIdentityRef.current = serialized;
        return siteIdentity;
      }
      return prev;
    });
  }, [siteIdentity]);

  // General settings state
  const [settingsDraft, setSettingsDraft] = useState<GeneralSettingsConfig | null>(generalSettings || null);
  const [savingSettings, setSavingSettings] = useState(false);
  const lastSyncedSettingsRef = useRef<string>(generalSettings ? JSON.stringify(generalSettings) : '');
  useEffect(() => {
    if (!generalSettings) return;
    const serialized = JSON.stringify(generalSettings);
    setSettingsDraft((prev) => {
      if (!prev) {
        lastSyncedSettingsRef.current = serialized;
        return generalSettings;
      }
      const isDirty = lastSyncedSettingsRef.current !== '' && JSON.stringify(prev) !== lastSyncedSettingsRef.current;
      if (isDirty) return prev;
      if (serialized !== lastSyncedSettingsRef.current) {
        lastSyncedSettingsRef.current = serialized;
        return generalSettings;
      }
      return prev;
    });
  }, [generalSettings]);

  // Public pages CMS state
  const [activePageSlug, setActivePageSlug] = useState<PublicPageSlug>('about');
  const [pageDraft, setPageDraft] = useState<PublicPageRecord | null>(null);
  const [pageLang, setPageLang] = useState<'fr' | 'en'>('fr');
  const [savingPage, setSavingPage] = useState(false);
  const lastSyncedPageRef = useRef<{ slug: string; json: string }>({ slug: '', json: '' });

  useEffect(() => {
    const found = publicPages.find((p) => p.slug === activePageSlug) || publicPages[0] || null;
    if (!found) return;
    const serialized = JSON.stringify(found);
    setPageDraft((prev) => {
      const switchedSlug = lastSyncedPageRef.current.slug !== found.slug;
      if (switchedSlug || !prev) {
        lastSyncedPageRef.current = { slug: found.slug, json: serialized };
        return JSON.parse(serialized) as PublicPageRecord;
      }
      const isDirty = lastSyncedPageRef.current.json !== '' && JSON.stringify(prev) !== lastSyncedPageRef.current.json;
      if (isDirty) return prev;
      if (serialized !== lastSyncedPageRef.current.json) {
        lastSyncedPageRef.current = { slug: found.slug, json: serialized };
        return JSON.parse(serialized) as PublicPageRecord;
      }
      return prev;
    });
  }, [activePageSlug, publicPages]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userRoleFilter !== 'all' && u.role !== userRoleFilter) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.company || '').toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userRoleFilter]);

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser?.fullName || !editingUser?.email) return;
    setSavingUser(true);
    try {
      if (editingUser.id) {
        const res = await api.updateManagedUser(editingUser.id, editingUser);
        setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
        flash(
          res.syncWarning
            ? `Profil mis à jour localement (${res.syncWarning}).`
            : 'Profil utilisateur mis à jour avec succès.',
          !res.syncWarning
        );
      } else {
        const res = await api.createManagedUser({
          fullName: editingUser.fullName,
          email: editingUser.email,
          role: editingUser.role || 'editor',
          status: editingUser.status || 'active',
          planCode: editingUser.planCode || 'starter',
          company: editingUser.company,
          phone: editingUser.phone,
          countryCode: editingUser.countryCode || 'BJ',
          notes: editingUser.notes,
        });
        setUsers((prev) => [res.user, ...prev]);
        flash(
          res.syncWarning
            ? `Utilisateur créé localement (${res.syncWarning}).`
            : 'Nouvel utilisateur créé.',
          !res.syncWarning
        );
      }
      setEditingUser(null);
      await Promise.resolve(onRefresh());
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur enregistrement utilisateur', false);
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      const res = await api.deleteManagedUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      flash(
        res.syncWarning
          ? `Utilisateur supprimé localement (${res.syncWarning}).`
          : 'Utilisateur supprimé.',
        !res.syncWarning
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Suppression impossible', false);
    }
  };

  const handleBrandingFileUpload = async (
    field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl',
    purpose: 'logo_light' | 'logo_dark' | 'favicon',
    file: File
  ) => {
    const label = purpose === 'favicon' ? 'Favicon' : purpose === 'logo_dark' ? 'Logo sombre' : 'Logo clair';
    const isIcoExt = /\.ico$/i.test(file.name);
    if (!isIcoExt && !/^image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon|gif|svg\+xml)$/i.test(file.type)) {
      flash('Format non pris en charge (utilisez PNG, JPG, WebP, GIF, SVG ou ICO).', false);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      flash('Fichier supérieur à 15 Mo pour un logo ou favicon.', false);
      return;
    }
    setUploadingAsset(purpose);
    setIdentitySaveMsg(null);
    try {
      const pre = await compressImageInBrowser(file, { preset: 'balanced', purpose });
      const uploaded = await api.compressAndUploadB2Media(pre.file, {
        preset: 'balanced',
        purpose,
        classification: 'logo',
        isPublic: true,
        originalSizeBytes: pre.originalBytes,
      });

      const saved = await api.updateSiteIdentity({ [field]: uploaded.publicUrl });
      lastSyncedIdentityRef.current = JSON.stringify(saved.identity);
      setIdentityDraft(saved.identity);
      onIdentityUpdated(saved.identity);

      const summary = `${formatBytes(uploaded.compression.originalBytes)} → ${formatBytes(uploaded.compression.compressedBytes)} (-${uploaded.compression.savedPct}%)`;
      setAssetSavings((prev) => ({ ...prev, [purpose]: summary }));

      if (uploaded.storedIn === 'backblaze_b2') {
        const msg = `${label} compressé (${summary}), enregistré dans le stockage cloud et appliqué en direct !`;
        setIdentitySaveMsg({ ok: true, text: msg });
        flash(msg, true);
      } else if (uploaded.b2Error) {
        const msg = `${label} appliqué via le stockage local (${summary}) : ${uploaded.b2Error}`;
        setIdentitySaveMsg({ ok: false, text: msg });
        flash(msg, false);
      } else {
        const msg = `${label} compressé (${summary}) et appliqué en direct.`;
        setIdentitySaveMsg({ ok: true, text: msg });
        flash(msg, true);
      }
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lors de la compression et de l’envoi vers le stockage cloud';
      setIdentitySaveMsg({ ok: false, text: msg });
      flash(msg, false);
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleLoadB2BrandingObjects = async () => {
    setB2RecoveryOpen(true);
    setB2RecoveryLoading(true);
    setB2RecoveryError(null);
    try {
      const res = await api.listB2BrandingObjects();
      setB2RecoveryBucket(res.bucket || '');
      setB2RecoveryObjects(res.objects || []);
      if (!res.configured) {
        setB2RecoveryError('Stockage médias cloud non configuré sur le serveur.');
      } else if (res.error) {
        setB2RecoveryError(res.error);
      }
    } catch (err) {
      setB2RecoveryError(err instanceof Error ? err.message : 'Impossible de lister le stockage cloud');
    } finally {
      setB2RecoveryLoading(false);
    }
  };

  const handleReattachB2Object = async (
    obj: {
      bucket: string;
      key: string;
      filename: string;
      sizeBytes: number;
      mimeType: string;
    },
    field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl'
  ) => {
    setB2RecoveryAttaching(`${obj.key}:${field}`);
    setIdentitySaveMsg(null);
    try {
      const res = await api.reattachB2Branding({
        objectKey: obj.key,
        bucket: obj.bucket,
        field,
        mimeType: obj.mimeType,
        sizeBytes: obj.sizeBytes,
      });
      lastSyncedIdentityRef.current = JSON.stringify(res.identity);
      setIdentityDraft(res.identity);
      onIdentityUpdated(res.identity);
      const label = field === 'faviconUrl' ? 'Favicon' : field === 'logoDarkUrl' ? 'Logo sombre' : 'Logo clair';
      const msg = `${label} rattaché depuis le stockage cloud (${obj.filename}) et synchronisé.`;
      setIdentitySaveMsg({ ok: true, text: msg });
      flash(msg, true);
      onRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de rattacher ce média cloud';
      setIdentitySaveMsg({ ok: false, text: msg });
      flash(msg, false);
    } finally {
      setB2RecoveryAttaching(null);
    }
  };

  const handleBrandingUrlChange = (field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl', value: string) => {
    if (isForbiddenBase64Url(value)) {
      flash('Les URLs d’images intégrées ne sont pas autorisées : importez votre image pour l’optimiser vers le stockage cloud.', false);
      return;
    }
    setIdentityDraft((d) => (d ? { ...d, [field]: value } : d));
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identityDraft) return;
    if (
      isForbiddenBase64Url(identityDraft.logoLightUrl) ||
      isForbiddenBase64Url(identityDraft.logoDarkUrl) ||
      isForbiddenBase64Url(identityDraft.faviconUrl)
    ) {
      flash('Images intégrées non autorisées dans les champs URL. Utilisez le bouton d’import.', false);
      return;
    }
    setSavingIdentity(true);
    setIdentitySaveMsg(null);
    try {
      const res = await api.updateSiteIdentity(identityDraft);
      lastSyncedIdentityRef.current = JSON.stringify(res.identity);
      setIdentityDraft(res.identity);
      onIdentityUpdated(res.identity);
      const okText = res.syncWarning
        ? `Identité enregistrée localement (${res.syncWarning}).`
        : 'Identité du site, logos, favicon et contacts enregistrés avec succès !';
      setIdentitySaveMsg({ ok: !res.syncWarning, text: okText });
      flash(okText, !res.syncWarning);
      await Promise.resolve(onRefresh());
    } catch (err) {
      const errText = err instanceof Error ? err.message : 'Erreur mise à jour identité';
      setIdentitySaveMsg({ ok: false, text: errText });
      flash(errText, false);
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleSelectBrandDisplayMode = async (nextMode: BrandDisplayMode) => {
    if (!identityDraft || brandModeSaving) return;
    const prevMode = resolveBrandDisplayMode(identityDraft);
    setBrandModeSaving(true);
    setIdentitySaveMsg(null);
    setIdentityDraft((prev) =>
      prev ? { ...prev, brandDisplayMode: nextMode, showSiteNameWithLogo: nextMode !== 'logo_only' } : prev
    );
    try {
      const res = await api.updateSiteIdentity({
        brandDisplayMode: nextMode,
        showSiteNameWithLogo: nextMode !== 'logo_only',
      });
      lastSyncedIdentityRef.current = JSON.stringify(res.identity);
      setIdentityDraft(res.identity);
      onIdentityUpdated(res.identity);
      const labels: Record<BrandDisplayMode, string> = {
        logo_only: 'Mode activé : Logo seul (le nom texte est masqué).',
        text_only: 'Mode activé : Texte seul (le logo est masqué).',
        logo_and_text: 'Mode activé : Logo + Texte.',
      };
      const text = res.syncWarning ? `${labels[nextMode]} (${res.syncWarning})` : labels[nextMode];
      setIdentitySaveMsg({ ok: !res.syncWarning, text });
      flash(text, !res.syncWarning);
      await Promise.resolve(onRefresh());
    } catch (err) {
      setIdentityDraft((prev) =>
        prev ? { ...prev, brandDisplayMode: prevMode, showSiteNameWithLogo: prevMode !== 'logo_only' } : prev
      );
      const errText = err instanceof Error ? err.message : 'Impossible de mettre à jour le mode d’affichage';
      setIdentitySaveMsg({ ok: false, text: errText });
      flash(errText, false);
    } finally {
      setBrandModeSaving(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      const res = await api.updateGeneralSettings(settingsDraft);
      lastSyncedSettingsRef.current = JSON.stringify(res.settings);
      setSettingsDraft(res.settings);
      onSettingsUpdated(res.settings);
      if (res.settings.defaultLanguage && res.settings.defaultLanguage !== generalSettings?.defaultLanguage) {
        setLocaleLanguage(res.settings.defaultLanguage);
      }
      if (res.settings.currency && res.settings.currency !== generalSettings?.currency) {
        setLocaleCurrency(res.settings.currency);
      }
      if (res.syncWarning) {
        flash(`Paramètres enregistrés localement (${res.syncWarning}).`, false);
      } else {
        flash('Paramètres généraux enregistrés et synchronisés.');
      }
      await Promise.resolve(onRefresh());
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur mise à jour paramètres', false);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSavePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pageDraft) return;
    setSavingPage(true);
    try {
      const res = await api.updatePublicPage(pageDraft.slug, pageDraft);
      lastSyncedPageRef.current = { slug: res.page.slug, json: JSON.stringify(res.page) };
      setPageDraft(JSON.parse(JSON.stringify(res.page)) as PublicPageRecord);
      const nextPages = publicPages.map((p) => (p.slug === res.page.slug ? res.page : p));
      onPagesUpdated(nextPages);
      if (res.syncWarning) {
        flash(`Page « ${PAGE_LABELS[res.page.slug]} » enregistrée localement (${res.syncWarning}).`, false);
      } else {
        flash(`Page « ${PAGE_LABELS[res.page.slug]} » enregistrée et publiée.`);
      }
      await Promise.resolve(onRefresh());
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur enregistrement page', false);
    } finally {
      setSavingPage(false);
    }
  };

  const handleResetPage = async () => {
    if (!pageDraft) return;
    setSavingPage(true);
    try {
      const res = await api.resetPublicPage(pageDraft.slug);
      onPagesUpdated(res.pages);
      const refreshed = res.pages.find((p) => p.slug === pageDraft.slug);
      if (refreshed) {
        const json = JSON.stringify(refreshed);
        lastSyncedPageRef.current = { slug: refreshed.slug, json };
        setPageDraft(JSON.parse(json) as PublicPageRecord);
      }
      if (res.syncWarning) {
        flash(`Page réinitialisée localement (${res.syncWarning}).`, false);
      } else {
        flash(`Page « ${PAGE_LABELS[pageDraft.slug]} » réinitialisée aux modèles dynamiques Groupe Genuis Box.`);
      }
      await Promise.resolve(onRefresh());
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur réinitialisation page', false);
    } finally {
      setSavingPage(false);
    }
  };

  const updatePageSection = (idx: number, field: keyof PublicPageSection, value: string) => {
    if (!pageDraft) return;
    const key = pageLang === 'fr' ? 'sectionsFr' : 'sectionsEn';
    const next = [...pageDraft[key]];
    next[idx] = { ...next[idx], [field]: value };
    setPageDraft({ ...pageDraft, [key]: next });
  };

  const addPageSection = () => {
    if (!pageDraft) return;
    const key = pageLang === 'fr' ? 'sectionsFr' : 'sectionsEn';
    setPageDraft({
      ...pageDraft,
      [key]: [...pageDraft[key], { heading: 'Nouvelle section', body: '' }],
    });
  };

  const removePageSection = (idx: number) => {
    if (!pageDraft) return;
    const key = pageLang === 'fr' ? 'sectionsFr' : 'sectionsEn';
    setPageDraft({
      ...pageDraft,
      [key]: pageDraft[key].filter((_, i) => i !== idx),
    });
  };

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'Tableau Admin', icon: LayoutDashboard },
    { id: 'users', label: 'Utilisateurs & Profils', icon: Users },
    { id: 'identity', label: 'Identité, Logos & Contacts', icon: Palette },
    { id: 'settings', label: 'Paramètres généraux', icon: Settings },
    { id: 'pages', label: 'Pages légales & À propos', icon: FileText },
    { id: 'sites', label: 'Tous les sites', icon: Layers },
    { id: 'wp_plugin', label: 'Plugin WordPress', icon: Plug },
    { id: 'browser_ext', label: 'Extension Navigateur', icon: Puzzle },
    { id: 'billing', label: 'Forfaits, Paiements & Système', icon: CreditCard },
    { id: 'supabase', label: 'Base de données & Sync', icon: Database },
    { id: 'servers', label: lang === 'fr' ? 'Serveurs & Variables' : 'Servers & Env Vars', icon: Server },
    { id: 'security', label: lang === 'fr' ? 'Sécurité & OTP' : 'Security & OTP', icon: KeyRound },
  ];

  const activeUsersCount = users.filter((u) => u.status === 'active').length;
  const totalRevenueUsd = paymentTransactions
    .filter((p) => p.status === 'confirmed')
    .reduce((acc, p) => acc + p.amountUsd, 0);

  return (
    <div className="space-y-6">
      {/* Admin Header Banner (hidden when embedded via sidebar navigation) */}
      {!controlledTab && (
      <div className="rounded-2xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/25 p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <ShieldCheck className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Espace Administrateur Complet' : 'Full Administrator Console'}</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-950 dark:text-white">
            {lang === 'fr' ? 'Administration globale de la plateforme' : 'Platform Administration'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            {lang === 'fr'
              ? 'Gérez tous les utilisateurs, les profils, les sites, l’identité visuelle (logos clair/sombre, favicon, contacts), les paramètres généraux et les pages publiques.'
              : 'Manage all users, profiles, sites, visual branding (light/dark logos, favicon, contacts), global settings, and public pages.'}
          </p>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto gseo-snap-x gseo-no-scrollbar shrink-0 max-w-full pb-1">
          {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[]).map((slug) => (
            <button
              key={slug}
              type="button"
              onClick={() => onOpenPublicPage(slug)}
              className="gseo-snap-start shrink-0 inline-flex items-center gap-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700/60 bg-white/90 dark:bg-slate-900/70 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500 whitespace-nowrap"
            >
              <span>{PAGE_LABELS[slug]}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>
      )}

      {/* Navigation Tabs (hidden when controlled from sidebar) */}
      {!controlledTab && (
      <div className="flex items-center gap-1 overflow-x-auto gseo-snap-x gseo-no-scrollbar border-b border-slate-200 dark:border-slate-800 pb-px">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`gseo-snap-start min-h-[44px] px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                tab === t.id
                  ? 'border-indigo-600 text-indigo-700 dark:text-indigo-300 dark:border-indigo-400 font-semibold'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>
      )}

      {/* Extensions sub-switcher when controlled via sidebar */}
      {controlledTab === 'extensions' && (
        <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
          <button
            type="button"
            onClick={() => setExtSubTab('wp_plugin')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              extSubTab === 'wp_plugin'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-[#0F1623] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
            }`}
          >
            <Plug className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Plugin WordPress' : 'WordPress Plugin'}</span>
          </button>
          <button
            type="button"
            onClick={() => setExtSubTab('browser_ext')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors ${
              extSubTab === 'browser_ext'
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'bg-white dark:bg-[#0F1623] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:border-indigo-300'
            }`}
          >
            <Puzzle className="w-3.5 h-3.5" />
            <span>{lang === 'fr' ? 'Extension Navigateur' : 'Browser Extension'}</span>
          </button>
        </div>
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Utilisateurs enregistrés</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white">{users.length}</p>
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">{activeUsersCount} actif(s)</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Sites suivis sur la plateforme</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white">{sites.length}</p>
              <p className="text-[11px] text-slate-500 mt-1">
                {sites.filter((s) => s.trackingStatus === 'tracking_active').length} autorisé(s)
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Pages publiques actives</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white">
                {publicPages.filter((p) => p.published).length} / 4
              </p>
              <p className="text-[11px] text-slate-500 mt-1">À propos, Confidentialité, Légal, CGU</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5">
              <p className="text-xs text-slate-500">Paiements confirmés</p>
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white">
                {formatMoneyConverted(totalRevenueUsd, 'USD', localeCurrency, lang)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">{paymentTransactions.length} transaction(s)</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { id: 'users' as AdminTab, title: 'Gérer les utilisateurs', desc: 'Créer, modifier les profils, attribuer les rôles, suspendre ou supprimer.' },
              { id: 'identity' as AdminTab, title: 'Identité, Logos & Favicon', desc: 'Nom du site, logo thème clair, logo thème sombre, favicon, contacts et réseaux.' },
              { id: 'settings' as AdminTab, title: 'Paramètres généraux', desc: 'Langue, devise, fuseau horaire, mode maintenance, bannière d’annonce.' },
              { id: 'pages' as AdminTab, title: 'Pages légales & À propos', desc: 'Éditer directement Politique de confidentialité, Mentions légales, À propos et CGU.' },
              { id: 'sites' as AdminTab, title: 'Supervision des sites', desc: 'Contrôler tous les sites enregistrés, leur clé unique et leur statut de suivi.' },
              { id: 'wp_plugin' as AdminTab, title: 'Suivi Plugin WordPress', desc: 'Téléchargements, activations, actions, désactivations, suppressions et motifs facultatifs.' },
              { id: 'browser_ext' as AdminTab, title: 'Suivi Extension Navigateur', desc: 'Installations par navigateur, audits lancés, désinstallations et commentaires utilisateurs.' },
              { id: 'billing' as AdminTab, title: 'Forfaits & Paiements', desc: 'Configurer les offres, crédits, règles d’injection, paiements et journaux d’audit.' },
              { id: 'supabase' as AdminTab, title: 'Base de données & Sync', desc: 'Initialiser les tables et synchroniser toutes les données applicatives.' },
              { id: 'servers' as AdminTab, title: 'Serveurs & Variables', desc: 'Centraliser URLs de callback, webhooks, origines WhatsAds/Geniis et statut des variables serveur (protégé par mot de passe + OTP).' },
              { id: 'security' as AdminTab, title: 'Sécurité & OTP', desc: 'Configurer le nombre de chiffres OTP, la durée de validité, le verrouillage, les mots de passe et le coffre.' },
            ].map((card) => (
              <button
                key={card.id}
                type="button"
                onClick={() => setTab(card.id)}
                className="text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 hover:border-indigo-500 transition-colors space-y-1.5"
              >
                <p className="text-sm font-semibold text-slate-950 dark:text-white">{card.title}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">{card.desc}</p>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: 360° USERS & PROFILES MANAGEMENT */}
      {tab === 'users' && (
        <AdminUsersPanel
          users={users}
          sites={sites}
          adminAuditLogs={adminAuditLogs}
          lang={lang}
          currentActorEmail={currentActorEmail}
          onTestAccountsUpdated={onTestAccountsUpdated}
          onRefresh={onRefresh}
          onNotify={(msg, isError) => notifyLegacy(msg, isError, { category: 'admin', scope: 'admin' })}
          onOpenAccountCockpit={onOpenAccountCockpit}
          autoOpenNewUserToken={autoOpenNewUserToken}
        />
      )}

      {/* TAB 3: FULL SITE IDENTITY (LIGHT LOGO, DARK LOGO, FAVICON, CONTACTS, SOCIALS) */}
      {tab === 'identity' && identityDraft && (
        <form onSubmit={handleSaveIdentity} className="space-y-6">
          {/* Logos & Favicon */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-indigo-600" />
                Logos (thème clair & thème sombre) et Favicon
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleLoadB2BrandingObjects()}
                  disabled={b2RecoveryLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 px-2.5 py-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${b2RecoveryLoading ? 'animate-spin' : ''}`} />
                  Récupérer depuis le coffre cloud
                </button>
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                  Stockage cloud + accès public permanent
                </span>
              </div>
            </div>
            {b2RecoveryOpen && (
              <div className="rounded-xl border border-indigo-200 dark:border-indigo-800/70 bg-indigo-50/50 dark:bg-indigo-950/20 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Fichiers trouvés dans le coffre médias cloud {b2RecoveryBucket ? `(${b2RecoveryBucket})` : ''}
                  </p>
                  <button
                    type="button"
                    onClick={() => setB2RecoveryOpen(false)}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {b2RecoveryLoading ? (
                  <p className="text-xs text-slate-500">Recherche des logos dans le bucket...</p>
                ) : b2RecoveryError ? (
                  <p className="text-xs text-rose-600 dark:text-rose-400">{b2RecoveryError}</p>
                ) : b2RecoveryObjects.length === 0 ? (
                  <p className="text-xs text-slate-500">Aucun logo ou favicon trouvé dans ce bucket.</p>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {b2RecoveryObjects.map((obj) => (
                      <div
                        key={obj.key}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{obj.filename}</p>
                          <p className="text-[10px] font-mono text-slate-500 truncate">
                            {formatBytes(obj.sizeBytes)}{obj.lastModified ? ` · ${new Date(obj.lastModified).toLocaleDateString('fr-FR')}` : ''} · {obj.key}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {(['logoLightUrl', 'logoDarkUrl', 'faviconUrl'] as const).map((field) => (
                            <button
                              key={field}
                              type="button"
                              disabled={Boolean(b2RecoveryAttaching)}
                              onClick={() => void handleReattachB2Object(obj, field)}
                              className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-500 hover:text-indigo-600 dark:hover:text-indigo-300 transition-colors cursor-pointer disabled:opacity-50"
                            >
                              {b2RecoveryAttaching === `${obj.key}:${field}`
                                ? '...'
                                : field === 'logoLightUrl'
                                  ? 'Clair'
                                  : field === 'logoDarkUrl'
                                    ? 'Sombre'
                                    : 'Favicon'}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {/* Light Logo */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">Logo — Thème clair</p>
                  {assetSavings.logo_light && (
                    <span className="text-[10px] font-mono text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      {assetSavings.logo_light}
                    </span>
                  )}
                </div>
                <div className="h-20 rounded-lg border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center p-2">
                  <img
                    key={`light-card-${resolveBrandAssetUrl(identityDraft.logoLightUrl, identityDraft.updatedAt)}`}
                    src={resolveBrandAssetUrl(identityDraft.logoLightUrl, identityDraft.updatedAt)}
                    alt="Logo clair"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                    }}
                    className="max-h-14 max-w-full object-contain"
                  />
                </div>
                <input
                  type="text"
                  value={identityDraft.logoLightUrl}
                  onChange={(e) => handleBrandingUrlChange('logoLightUrl', e.target.value)}
                  placeholder="https://... ou /api/storage/b2/public/..."
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 hover:underline cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAsset === 'logo_light' ? 'Compression & envoi…' : 'Compresser & envoyer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingAsset !== null}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleBrandingFileUpload('logoLightUrl', 'logo_light', f);
                    }}
                  />
                </label>
              </div>

              {/* Dark Logo */}
              <div className="rounded-xl border border-slate-800 bg-[#0B0F19] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-white">Logo — Thème sombre</p>
                  {assetSavings.logo_dark && (
                    <span className="text-[10px] font-mono text-teal-300 bg-teal-500/15 px-1.5 py-0.5 rounded">
                      {assetSavings.logo_dark}
                    </span>
                  )}
                </div>
                <div className="h-20 rounded-lg border border-dashed border-slate-700 bg-slate-900/70 flex items-center justify-center p-2">
                  <img
                    key={`dark-card-${resolveBrandAssetUrl(identityDraft.logoDarkUrl, identityDraft.updatedAt)}`}
                    src={resolveBrandAssetUrl(identityDraft.logoDarkUrl, identityDraft.updatedAt)}
                    alt="Logo sombre"
                    onError={(e) => {
                      if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                    }}
                    className="max-h-14 max-w-full object-contain"
                  />
                </div>
                <input
                  type="text"
                  value={identityDraft.logoDarkUrl}
                  onChange={(e) => handleBrandingUrlChange('logoDarkUrl', e.target.value)}
                  placeholder="https://... ou /api/storage/b2/public/..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-400 hover:underline cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAsset === 'logo_dark' ? 'Compression & envoi…' : 'Compresser & envoyer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    disabled={uploadingAsset !== null}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleBrandingFileUpload('logoDarkUrl', 'logo_dark', f);
                    }}
                  />
                </label>
              </div>

              {/* Favicon */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">Favicon (96px max)</p>
                  {assetSavings.favicon && (
                    <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                      {assetSavings.favicon}
                    </span>
                  )}
                </div>
                <div className="h-20 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 flex items-center justify-between gap-3 px-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <img
                      key={`fav-lg-${resolveBrandAssetUrl(identityDraft.faviconUrl, identityDraft.updatedAt)}`}
                      src={resolveBrandAssetUrl(identityDraft.faviconUrl, identityDraft.updatedAt)}
                      alt="Favicon"
                      onError={(e) => {
                        if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                      }}
                      className="w-10 h-10 object-contain rounded shrink-0"
                    />
                    <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-900 px-2.5 py-1.5 flex items-center gap-1.5 max-w-[150px] shadow-xs">
                      <img
                        key={`fav-sm-${resolveBrandAssetUrl(identityDraft.faviconUrl, identityDraft.updatedAt)}`}
                        src={resolveBrandAssetUrl(identityDraft.faviconUrl, identityDraft.updatedAt)}
                        alt=""
                        onError={(e) => {
                          if (!e.currentTarget.src.endsWith('/icon.svg')) e.currentTarget.src = '/icon.svg';
                        }}
                        className="w-3.5 h-3.5 object-contain rounded-sm shrink-0"
                      />
                      <span className="text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate">
                        {identityDraft.siteName || 'Genuis SEO'}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10px] text-slate-400 shrink-0 hidden sm:inline">Onglet</span>
                </div>
                <input
                  type="text"
                  value={identityDraft.faviconUrl}
                  onChange={(e) => handleBrandingUrlChange('faviconUrl', e.target.value)}
                  placeholder="https://... ou /api/storage/b2/public/..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <label className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer">
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploadingAsset === 'favicon' ? 'Compression & envoi…' : 'Compresser & envoyer'}</span>
                  <input
                    type="file"
                    accept="image/png,image/x-icon,image/vnd.microsoft.icon,image/jpeg,image/webp,.ico"
                    disabled={uploadingAsset !== null}
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) void handleBrandingFileUpload('faviconUrl', 'favicon', f);
                    }}
                  />
                </label>
              </div>
            </div>

            {/* 3-Mode Selector: Logo seul / Texte seul / Logo + Texte + Aperçu en direct */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/50 p-4 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    Mode d’affichage de la marque dans l’en-tête et le pied de page
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Choisissez exactement ce qui s’affiche : Logo seul, Texte seul ou Logo + Texte. Le changement est enregistré immédiatement.
                  </p>
                </div>
                {brandModeSaving && (
                  <span className="text-[11px] font-medium text-indigo-600 dark:text-indigo-400 shrink-0">
                    Enregistrement…
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="Mode d'affichage de la marque">
                {(
                  [
                    { id: 'logo_only', label: 'Logo seul', hint: 'Idéal si le nom est déjà dans votre logo' },
                    { id: 'text_only', label: 'Texte seul', hint: 'Affiche uniquement le nom du site' },
                    { id: 'logo_and_text', label: 'Logo + Texte', hint: 'Affiche le logo suivi du nom du site' },
                  ] as Array<{ id: BrandDisplayMode; label: string; hint: string }>
                ).map((opt) => {
                  const active = resolveBrandDisplayMode(identityDraft) === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="radio"
                      aria-checked={active}
                      disabled={brandModeSaving}
                      onClick={() => void handleSelectBrandDisplayMode(opt.id)}
                      className={`text-left rounded-xl border px-3.5 py-3 transition-all ${
                        active
                          ? 'bg-indigo-600 border-indigo-600 text-white shadow-sm'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:border-indigo-400'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold">{opt.label}</span>
                        <span
                          className={`w-3.5 h-3.5 rounded-full border-2 flex items-center justify-center ${
                            active ? 'border-white bg-white/25' : 'border-slate-300 dark:border-slate-500'
                          }`}
                        >
                          {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                        </span>
                      </div>
                      <p className={`text-[11px] mt-1 ${active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                        {opt.hint}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Aperçu en direct du rendu */}
              {(() => {
                const { showLogo, showText } = getBrandDisplayFlags(identityDraft);
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                    <div className="rounded-lg border border-slate-200 bg-white px-4 py-3 flex items-center gap-3 min-h-[140px]">
                      <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold mr-1 shrink-0">Clair</span>
                      {showLogo && (
                        <BrandLogo
                          key={`preview-light-${resolveBrandAssetUrl(identityDraft.logoLightUrl, identityDraft.updatedAt)}`}
                          src={resolveBrandAssetUrl(identityDraft.logoLightUrl, identityDraft.updatedAt)}
                          alt={identityDraft.siteName}
                          className={`${showText ? 'h-16 max-w-[260px]' : 'h-20 max-w-[300px]'} w-auto rounded-md object-contain shrink-0`}
                        />
                      )}
                      {showText && (
                        <span className="font-display font-bold text-lg text-slate-900 whitespace-nowrap truncate">
                          {identityDraft.siteName || 'Genuis SEO'}
                        </span>
                      )}
                    </div>
                    <div className="rounded-lg border border-slate-800 bg-[#0B0F19] px-4 py-3 flex items-center gap-3 min-h-[140px]">
                      <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold mr-1 shrink-0">Sombre</span>
                      {showLogo && (
                        <BrandLogo
                          key={`preview-dark-${resolveBrandAssetUrl(identityDraft.logoDarkUrl || identityDraft.logoLightUrl, identityDraft.updatedAt)}`}
                          src={resolveBrandAssetUrl(identityDraft.logoDarkUrl || identityDraft.logoLightUrl, identityDraft.updatedAt)}
                          alt={identityDraft.siteName}
                          className={`${showText ? 'h-16 max-w-[260px]' : 'h-20 max-w-[300px]'} w-auto rounded-md object-contain shrink-0`}
                        />
                      )}
                      {showText && (
                        <span className="font-display font-bold text-lg text-white whitespace-nowrap truncate">
                          {identityDraft.siteName || 'Genuis SEO'}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          {/* Brand & Legal Details */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-indigo-600" />
              Identité de la marque & Coordonnées officielles
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {[
                { key: 'siteName', label: 'Nom du site' },
                { key: 'tagline', label: 'Slogan' },
                { key: 'companyLegalName', label: 'Raison sociale' },
                { key: 'registrationNumber', label: 'N° d’immatriculation (RCCM / SIRET)' },
                { key: 'hostingProvider', label: 'Hébergeur' },
                { key: 'contactEmail', label: 'E-mail de contact' },
                { key: 'supportEmail', label: 'E-mail support' },
                { key: 'phone', label: 'Téléphone' },
                { key: 'whatsapp', label: 'WhatsApp' },
                { key: 'address', label: 'Adresse postale' },
                { key: 'city', label: 'Ville' },
                { key: 'country', label: 'Pays' },
                { key: 'openingHours', label: 'Horaires d’ouverture' },
              ].map((f) => (
                <label key={f.key} className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-300 font-medium">{f.label}</span>
                  <input
                    value={String((identityDraft as unknown as Record<string, string>)[f.key] || '')}
                    onChange={(e) => setIdentityDraft({ ...identityDraft, [f.key]: e.target.value })}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </label>
              ))}
              <label className="space-y-1 sm:col-span-2 lg:col-span-3">
                <span className="text-slate-600 dark:text-slate-300 font-medium">Description courte</span>
                <textarea
                  rows={2}
                  value={identityDraft.shortDescription}
                  onChange={(e) => setIdentityDraft({ ...identityDraft, shortDescription: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
            </div>
          </div>

          {/* Social Links */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-950 dark:text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-indigo-600" />
              Réseaux sociaux officiels
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
              {(['facebook', 'instagram', 'linkedin', 'twitter', 'youtube'] as const).map((net) => (
                <label key={net} className="space-y-1">
                  <span className="text-slate-600 dark:text-slate-300 font-medium capitalize">{net}</span>
                  <input
                    value={identityDraft.socials[net] || ''}
                    onChange={(e) =>
                      setIdentityDraft({
                        ...identityDraft,
                        socials: { ...identityDraft.socials, [net]: e.target.value },
                      })
                    }
                    placeholder="https://..."
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-end gap-3">
            {identitySaveMsg && (
              <div
                role="status"
                className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
                  identitySaveMsg.ok
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200'
                    : 'border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/50 dark:text-rose-200'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{identitySaveMsg.text}</span>
              </div>
            )}
            <button
              type="submit"
              disabled={savingIdentity}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold shrink-0"
            >
              <Save className="w-4 h-4" />
              <span>{savingIdentity ? 'Enregistrement…' : 'Enregistrer l’identité du site'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 4: GENERAL SETTINGS */}
      {tab === 'settings' && settingsDraft && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-6"
        >
          <h2 className="text-base font-bold text-slate-950 dark:text-white">Paramètres généraux de la plateforme</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Langue par défaut (monde entier)</span>
              <select
                value={settingsDraft.defaultLanguage}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultLanguage: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                {[...WORLD_LANGUAGES]
                  .sort((a, b) => Number(b.builtIn) - Number(a.builtIn) || a.name.localeCompare(b.name))
                  .map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeName} — {l.name} ({l.code.toUpperCase()}){l.builtIn ? ' ★' : ''}
                    </option>
                  ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Devise principale (monde entier)</span>
              <select
                value={settingsDraft.currency}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, currency: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                {WORLD_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol}) — {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Fuseau horaire</span>
              <input
                value={settingsDraft.timezone}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, timezone: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-5 text-xs">
            {[
              { key: 'registrationEnabled', label: 'Autoriser les nouvelles inscriptions' },
              { key: 'agencyAutoApprove', label: 'Activer automatiquement les nouvelles Agences inscrites (sinon validation manuelle Admin)' },
              { key: 'autoTrackingDefault', label: 'Activer automatiquement la vérification du script sur les nouveaux sites' },
              { key: 'cookieConsentBanner', label: 'Afficher l’information de respect de la vie privée' },
              { key: 'announcementEnabled', label: 'Afficher une bannière d’annonce globale' },
              { key: 'maintenanceMode', label: 'Activer le mode maintenance' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 dark:border-slate-800 px-4 py-3 cursor-pointer">
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={item.key === 'agencyAutoApprove'
                    ? settingsDraft.agencyAutoApprove !== false
                    : Boolean((settingsDraft as unknown as Record<string, boolean>)[item.key])}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}

            <label className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-slate-100 dark:border-slate-800 px-4 py-3">
              <span className="font-medium text-slate-800 dark:text-slate-200">
                Rôle attribué par défaut aux nouveaux inscrits « Utilisateur »
              </span>
              <select
                value={settingsDraft.defaultNewUserRole || 'editor'}
                onChange={(e) =>
                  setSettingsDraft({
                    ...settingsDraft,
                    defaultNewUserRole: e.target.value as ManagedUserRole,
                  })
                }
                className="min-h-[36px] rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-slate-900 dark:text-white"
              >
                <option value="editor">Utilisateur / Éditeur (standard)</option>
                <option value="analyst">Analyste (lecture + rapports)</option>
                <option value="viewer">Lecteur (consultation seule)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Texte de la bannière d’annonce</span>
              <input
                value={settingsDraft.announcementText}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, announcementText: e.target.value })}
                placeholder="Ex: Nouvelle version V1.0 disponible !"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Message du mode maintenance</span>
              <input
                value={settingsDraft.maintenanceMessage}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, maintenanceMessage: e.target.value })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              />
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              <Save className="w-4 h-4" />
              <span>{savingSettings ? 'Enregistrement…' : 'Enregistrer les paramètres'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 5: PUBLIC PAGES CMS */}
      {tab === 'pages' && pageDraft && (
        <form onSubmit={handleSavePage} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[]).map((slug) => (
                <button
                  key={slug}
                  type="button"
                  onClick={() => setActivePageSlug(slug)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium border transition-colors ${
                    activePageSlug === slug
                      ? 'bg-indigo-600 border-indigo-600 text-white'
                      : 'bg-white dark:bg-[#0F1623] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {PAGE_LABELS[slug]}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="flex rounded-xl bg-slate-100 dark:bg-slate-900 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setPageLang('fr')}
                  className={`px-3 py-1 rounded-lg font-medium ${pageLang === 'fr' ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white' : 'text-slate-500'}`}
                >
                  FR
                </button>
                <button
                  type="button"
                  onClick={() => setPageLang('en')}
                  className={`px-3 py-1 rounded-lg font-medium ${pageLang === 'en' ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white' : 'text-slate-500'}`}
                >
                  EN
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenPublicPage(pageDraft.slug)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Voir la page</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-5 text-xs">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1">
                <span className="font-medium text-slate-700 dark:text-slate-300">Titre ({pageLang.toUpperCase()})</span>
                <input
                  value={pageLang === 'fr' ? pageDraft.titleFr : pageDraft.titleEn}
                  onChange={(e) =>
                    setPageDraft({
                      ...pageDraft,
                      ...(pageLang === 'fr' ? { titleFr: e.target.value } : { titleEn: e.target.value }),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
              <label className="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pageDraft.published}
                  onChange={(e) => setPageDraft({ ...pageDraft, published: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">Page publiée publiquement</span>
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Surtitre / Kicker ({pageLang.toUpperCase()})</span>
                <input
                  value={(pageLang === 'fr' ? pageDraft.kickerFr : pageDraft.kickerEn) || ''}
                  onChange={(e) =>
                    setPageDraft({
                      ...pageDraft,
                      ...(pageLang === 'fr' ? { kickerFr: e.target.value } : { kickerEn: e.target.value }),
                    })
                  }
                  placeholder="Ex: Gouvernance, éditeur & groupe Genuis Box"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">Sous-titre ({pageLang.toUpperCase()})</span>
                <input
                  value={pageLang === 'fr' ? pageDraft.subtitleFr : pageDraft.subtitleEn}
                  onChange={(e) =>
                    setPageDraft({
                      ...pageDraft,
                      ...(pageLang === 'fr' ? { subtitleFr: e.target.value } : { subtitleEn: e.target.value }),
                    })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
              <label className="space-y-1 md:col-span-2">
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  Points clés affichés en haut (1 par ligne, {pageLang.toUpperCase()})
                </span>
                <textarea
                  rows={3}
                  value={((pageLang === 'fr' ? pageDraft.highlightsFr : pageDraft.highlightsEn) || []).join('\n')}
                  onChange={(e) => {
                    const list = e.target.value.split('\n');
                    setPageDraft({
                      ...pageDraft,
                      ...(pageLang === 'fr' ? { highlightsFr: list } : { highlightsEn: list }),
                    });
                  }}
                  placeholder="Ex: {{companyLegalName}} · {{city}}, {{country}}"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </label>
              <div className="md:col-span-2 rounded-xl border border-indigo-200/70 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 px-3.5 py-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                <strong className="text-indigo-700 dark:text-indigo-300">Variables dynamiques auto-synchronisées :</strong>{' '}
                <code>{'{{siteName}}'}</code>, <code>{'{{companyLegalName}}'}</code>, <code>{'{{registrationNumber}}'}</code>,{' '}
                <code>{'{{hostingProvider}}'}</code>, <code>{'{{fullAddress}}'}</code>, <code>{'{{city}}'}</code>,{' '}
                <code>{'{{country}}'}</code>, <code>{'{{contactEmail}}'}</code>, <code>{'{{supportEmail}}'}</code>,{' '}
                <code>{'{{phone}}'}</code>, <code>{'{{openingHours}}'}</code>. Toute modification dans l’onglet Identité s’applique automatiquement.
              </div>
            </div>

            <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-slate-900 dark:text-white">Sections de contenu ({pageLang.toUpperCase()})</p>
                <button
                  type="button"
                  onClick={addPageSection}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-medium"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ajouter une section</span>
                </button>
              </div>
              {(pageLang === 'fr' ? pageDraft.sectionsFr : pageDraft.sectionsEn).map((sec, idx) => (
                <div key={idx} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 p-4 space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      value={sec.heading}
                      onChange={(e) => updatePageSection(idx, 'heading', e.target.value)}
                      placeholder="Titre de section"
                      className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 font-semibold text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => removePageSection(idx)}
                      className="p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                      title="Supprimer cette section"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={sec.body}
                    onChange={(e) => updatePageSection(idx, 'body', e.target.value)}
                    placeholder="Contenu de la section…"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-800 dark:text-slate-200"
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={savingPage}
                onClick={handleResetPage}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réinitialiser par défaut (Groupe Genuis Box)</span>
              </button>
              <button
                type="submit"
                disabled={savingPage}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
              >
                <Save className="w-4 h-4" />
                <span>{savingPage ? 'Enregistrement…' : 'Enregistrer la page'}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 6: ALL SITES */}
      {tab === 'sites' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          {/* Mobile Native Site Cards */}
          <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80 max-h-[460px] overflow-y-auto gseo-scroll">
            {sites.map((s) => (
              <div key={`ms-${s.id}`} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-sm text-slate-900 dark:text-white truncate">{s.siteName}</p>
                    <p className="text-[11px] text-slate-500 font-mono truncate">{s.normalizedDomain}</p>
                  </div>
                  <span className="font-mono text-sm font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                    {s.seoScore}/100
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-500">
                  <span className={s.trackingStatus === 'tracking_active' ? 'text-emerald-700 dark:text-emerald-400 font-medium' : 'text-amber-700 dark:text-amber-400 font-medium'}>
                    {s.trackingStatus === 'tracking_active' ? 'Autorisé' : 'En attente'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{s.sourceProduct === 'genius_seo' ? 'Direct' : s.sourceProduct}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono truncate max-w-[140px]">{s.genuisSiteKey}</span>
                </div>
                <div className="flex items-center gap-2 pt-1">
                  {onInspectSite && (
                    <button
                      type="button"
                      onClick={() => onInspectSite(s.id)}
                      className="flex-1 min-h-[40px] rounded-xl bg-indigo-600 text-white text-xs font-semibold"
                    >
                      {lang === 'fr' ? 'Ouvrir' : 'Open'}
                    </button>
                  )}
                  {onArchiveSite && (
                    <button
                      type="button"
                      onClick={() => onArchiveSite(s.id)}
                      className="min-h-[40px] px-4 rounded-xl border border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400 text-xs font-medium"
                    >
                      Archiver
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden md:block overflow-x-auto gseo-scroll max-h-[420px]">
            <table className="w-full text-left text-xs">
              <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                <tr>
                  <th className="py-3 px-4 font-medium">Site</th>
                  <th className="py-3 px-4 font-medium">Origine</th>
                  <th className="py-3 px-4 font-medium">Clé unique</th>
                  <th className="py-3 px-4 font-medium">Suivi</th>
                  <th className="py-3 px-4 font-medium">Score SEO</th>
                  <th className="py-3 px-4 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {sites.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                    <td className="py-3 px-4">
                      <p className="font-semibold text-slate-900 dark:text-white">{s.siteName}</p>
                      <p className="text-[11px] text-slate-500 font-mono">{s.normalizedDomain}</p>
                    </td>
                    <td className="py-3 px-4 capitalize text-slate-600 dark:text-slate-300">
                      {s.sourceProduct === 'genius_seo' ? 'Direct' : s.sourceProduct}
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{s.genuisSiteKey}</td>
                    <td className="py-3 px-4">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                          s.trackingStatus === 'tracking_active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                        }`}
                      >
                        {s.trackingStatus === 'tracking_active' ? 'Autorisé' : 'En attente'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">{s.seoScore}/100</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                      {onInspectSite && (
                        <button
                          type="button"
                          onClick={() => onInspectSite(s.id)}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline font-semibold"
                        >
                          {lang === 'fr' ? 'Ouvrir' : 'Open'}
                        </button>
                      )}
                      {onArchiveSite && (
                        <button
                          type="button"
                          onClick={() => onArchiveSite(s.id)}
                          className="text-rose-600 dark:text-rose-400 hover:underline font-medium"
                        >
                          Archiver
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 7: BILLING, PLANS & SYSTEM (Existing AdminInfraView embedded cleanly) */}
      {tab === 'billing' && (
        <AdminInfraView
          lang={lang}
          site={activeSite}
          organization={organization}
          infra={infra}
          plans={plans}
          creditPacks={creditPacks}
          paidServices={paidServices}
          pricingMatrix={pricingMatrix}
          planFeatureCatalog={planFeatureCatalog}
          featureFlags={featureFlags}
          creditTransactions={creditTransactions}
          paymentTransactions={paymentTransactions}
          adminAuditLogs={adminAuditLogs}
          adaptersStatus={adaptersStatus}
          onRefresh={onRefresh}
        />
      )}
      {/* TAB 8: WORDPRESS PLUGIN LIFECYCLE */}
      {tab === 'wp_plugin' && (
        <AdminLifecyclePanel
          product="wordpress_plugin"
          lang={lang}
          onOpenPublicPage={onOpenWordPressPage}
        />
      )}

      {/* TAB 9: BROWSER EXTENSION LIFECYCLE */}
      {tab === 'browser_ext' && (
        <AdminLifecyclePanel
          product="browser_extension"
          lang={lang}
          onOpenPublicPage={onOpenExtensionPage}
        />
      )}

      {/* TAB 10: SUPABASE MANAGER */}
      {tab === 'supabase' && (
        <AdminSupabaseView
          lang={lang}
          infra={infra}
          onRefresh={onRefresh}
          onNotify={flash}
        />
      )}

      {/* TAB 11: SERVERS, BRIDGES & ENV VARS */}
      {tab === 'servers' && (
        <AdminServersEnvView
          lang={lang}
          onNotify={flash}
          onOpenSecurity={() => setTab('security')}
        />
      )}

      {/* TAB 12: SECURITY & OTP POLICY */}
      {tab === 'security' && (
        <AdminSecurityOtpView
          lang={lang}
          currentActorEmail={currentActorEmail}
          onTestAccountsUpdated={onTestAccountsUpdated}
          onNotify={flash}
          onOpenServers={() => setTab('servers')}
        />
      )}
    </div>
  );
};
