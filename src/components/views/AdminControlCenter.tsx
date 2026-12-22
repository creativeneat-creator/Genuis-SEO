import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  Palette,
  Plus,
  Save,
  Search,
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
  CreditTransaction,
  GeneralSettingsConfig,
  InfrastructureMetrics,
  Lang,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  Organization,
  PaymentTransactionRecord,
  PlanCode,
  PlanConfig,
  PublicPageRecord,
  PublicPageSection,
  PublicPageSlug,
  SiteIdentityConfig,
  SiteRecord,
} from '../../../shared/types';
import { api } from '../../lib/api';
import { compressImageInBrowser, formatBytes } from '../../lib/mediaCompression';
import { AdminInfraView } from './AdminInfraView';

type AdminTab = 'overview' | 'users' | 'identity' | 'settings' | 'pages' | 'sites' | 'billing';

interface AdminControlCenterProps {
  lang: Lang;
  sites: SiteRecord[];
  activeSite?: SiteRecord;
  organization: Organization;
  infra: InfrastructureMetrics;
  plans: PlanConfig[];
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
  onArchiveSite?: (siteId: string) => Promise<void>;
}

const ROLE_LABELS: Record<ManagedUserRole, string> = {
  owner: 'Propriétaire',
  admin: 'Administrateur',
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
  onArchiveSite,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [toast, setToast] = useState<{ ok: boolean; text: string } | null>(null);

  const flash = (text: string, ok = true) => {
    setToast({ ok, text });
    setTimeout(() => setToast(null), 3500);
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
  useEffect(() => {
    if (siteIdentity) setIdentityDraft(siteIdentity);
  }, [siteIdentity]);

  // General settings state
  const [settingsDraft, setSettingsDraft] = useState<GeneralSettingsConfig | null>(generalSettings || null);
  const [savingSettings, setSavingSettings] = useState(false);
  useEffect(() => {
    if (generalSettings) setSettingsDraft(generalSettings);
  }, [generalSettings]);

  // Public pages CMS state
  const [activePageSlug, setActivePageSlug] = useState<PublicPageSlug>('about');
  const [pageDraft, setPageDraft] = useState<PublicPageRecord | null>(null);
  const [pageLang, setPageLang] = useState<'fr' | 'en'>('fr');
  const [savingPage, setSavingPage] = useState(false);

  useEffect(() => {
    const found = publicPages.find((p) => p.slug === activePageSlug) || publicPages[0] || null;
    if (found) setPageDraft(JSON.parse(JSON.stringify(found)));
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
        flash('Profil utilisateur mis à jour avec succès.');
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
        flash('Nouvel utilisateur créé.');
      }
      setEditingUser(null);
      onRefresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur enregistrement utilisateur', false);
    } finally {
      setSavingUser(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    try {
      await api.deleteManagedUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
      flash('Utilisateur supprimé.');
      onRefresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Suppression impossible', false);
    }
  };

  const handleBrandingFileUpload = async (
    field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl',
    purpose: 'logo_light' | 'logo_dark' | 'favicon',
    file: File
  ) => {
    if (!/^image\/(png|jpeg|jpg|webp|x-icon|vnd\.microsoft\.icon|gif)$/i.test(file.type)) {
      flash('Format non pris en charge (utilisez PNG, JPG, WebP, GIF ou ICO).', false);
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      flash('Fichier supérieur à 15 Mo pour un logo ou favicon.', false);
      return;
    }
    setUploadingAsset(purpose);
    try {
      const pre = await compressImageInBrowser(file, { preset: 'balanced', purpose });
      const uploaded = await api.compressAndUploadB2Media(pre.file, {
        siteId: activeSite?.id,
        preset: 'balanced',
        purpose,
        classification: 'logo',
        originalSizeBytes: pre.originalBytes,
      });
      setIdentityDraft((d) => (d ? { ...d, [field]: uploaded.publicUrl } : d));
      const summary = `${formatBytes(uploaded.compression.originalBytes)} → ${formatBytes(uploaded.compression.compressedBytes)} (-${uploaded.compression.savedPct}%)`;
      setAssetSavings((prev) => ({ ...prev, [purpose]: summary }));
      flash(`Image compressée (${summary}) et envoyée vers Backblaze B2 (0 base64 en DB).`);
      onRefresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur compression / envoi vers Backblaze B2', false);
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleBrandingUrlChange = (field: 'logoLightUrl' | 'logoDarkUrl' | 'faviconUrl', value: string) => {
    if (isForbiddenBase64Url(value)) {
      flash('Les URL base64 (data:image/...) sont strictement interdites : importez votre image pour l’envoyer compressée sur Backblaze B2.', false);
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
      flash('Base64 interdit dans les URL de logos/favicon. Importez l’image via Backblaze B2.', false);
      return;
    }
    setSavingIdentity(true);
    try {
      const res = await api.updateSiteIdentity(identityDraft);
      setIdentityDraft(res.identity);
      onIdentityUpdated(res.identity);
      flash('Identité du site, logos, favicon et contacts mis à jour en direct !');
      onRefresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur mise à jour identité', false);
    } finally {
      setSavingIdentity(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsDraft) return;
    setSavingSettings(true);
    try {
      const res = await api.updateGeneralSettings(settingsDraft);
      setSettingsDraft(res.settings);
      onSettingsUpdated(res.settings);
      flash('Paramètres généraux enregistrés.');
      onRefresh();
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
      const nextPages = publicPages.map((p) => (p.slug === res.page.slug ? res.page : p));
      onPagesUpdated(nextPages);
      flash(`Page « ${PAGE_LABELS[res.page.slug]} » enregistrée et publiée.`);
      onRefresh();
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Erreur enregistrement page', false);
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
    { id: 'billing', label: 'Forfaits, Paiements & Système', icon: CreditCard },
  ];

  const activeUsersCount = users.filter((u) => u.status === 'active').length;
  const totalRevenueUsd = paymentTransactions
    .filter((p) => p.status === 'confirmed')
    .reduce((acc, p) => acc + p.amountUsd, 0);

  return (
    <div className="space-y-6">
      {/* Admin Header Banner */}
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

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {(['about', 'privacy', 'legal', 'terms'] as PublicPageSlug[]).map((slug) => (
            <button
              key={slug}
              type="button"
              onClick={() => onOpenPublicPage(slug)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700/60 bg-white/90 dark:bg-slate-900/70 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-indigo-500"
            >
              <span>{PAGE_LABELS[slug]}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          ))}
        </div>
      </div>

      {/* Feedback Toast */}
      {toast && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
            toast.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
              : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{toast.text}</span>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-slate-200 dark:border-slate-800 pb-px">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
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
              <p className="mt-1 font-mono text-2xl font-bold text-slate-950 dark:text-white">${totalRevenueUsd.toFixed(0)}</p>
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
              { id: 'billing' as AdminTab, title: 'Forfaits & Paiements', desc: 'Configurer les offres, crédits, règles d’injection, paiements et journaux d’audit.' },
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

      {/* TAB 2: USERS & PROFILES CRUD */}
      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Rechercher un utilisateur…"
                  className="pl-8 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white w-60"
                />
              </div>
              <select
                value={userRoleFilter}
                onChange={(e) => setUserRoleFilter(e.target.value as 'all' | ManagedUserRole)}
                className="py-2 px-3 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] text-slate-900 dark:text-white"
              >
                <option value="all">Tous les rôles</option>
                <option value="admin">Administrateurs</option>
                <option value="editor">Utilisateurs / Éditeurs</option>
                <option value="analyst">Analystes</option>
                <option value="viewer">Lecteurs</option>
              </select>
            </div>
            <button
              type="button"
              onClick={() =>
                setEditingUser({
                  fullName: '',
                  email: '',
                  role: 'editor',
                  status: 'active',
                  planCode: 'starter',
                  countryCode: 'BJ',
                })
              }
              className="inline-flex items-center justify-center gap-2 min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              <span>Ajouter un utilisateur</span>
            </button>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-500 border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
                  <tr>
                    <th className="py-3 px-4 font-medium">Profil</th>
                    <th className="py-3 px-4 font-medium">Entreprise / Contact</th>
                    <th className="py-3 px-4 font-medium">Rôle</th>
                    <th className="py-3 px-4 font-medium">Forfait</th>
                    <th className="py-3 px-4 font-medium">Statut</th>
                    <th className="py-3 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredUsers.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <p className="font-semibold text-slate-900 dark:text-white">{u.fullName}</p>
                        <p className="text-[11px] text-slate-500">{u.email}</p>
                      </td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <p>{u.company || '—'}</p>
                        <p className="text-[11px] text-slate-400">{u.phone || u.countryCode || '—'}</p>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                            u.role === 'admin' || u.role === 'owner'
                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                          }`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono uppercase text-[11px] text-slate-600 dark:text-slate-300">
                        {u.planCode}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium ${
                            u.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                              : u.status === 'suspended'
                                ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                                : 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                          }`}
                        >
                          {STATUS_LABELS[u.status]}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setEditingUser(u)}
                          className="text-indigo-600 dark:text-indigo-400 hover:underline font-medium"
                        >
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUser(u.id)}
                          className="text-rose-600 dark:text-rose-400 hover:underline inline-flex items-center"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        Aucun utilisateur trouvé.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {editingUser && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
              <form
                onSubmit={handleSaveUser}
                className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4 shadow-2xl"
              >
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-950 dark:text-white">
                    {editingUser.id ? 'Modifier le profil utilisateur' : 'Nouvel utilisateur'}
                  </h3>
                  <button type="button" onClick={() => setEditingUser(null)} className="text-slate-400 hover:text-slate-700">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Nom complet</span>
                    <input
                      required
                      value={editingUser.fullName || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, fullName: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Adresse e-mail</span>
                    <input
                      required
                      type="email"
                      value={editingUser.email || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, email: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Rôle</span>
                    <select
                      value={editingUser.role || 'editor'}
                      onChange={(e) => setEditingUser({ ...editingUser, role: e.target.value as ManagedUserRole })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="editor">Utilisateur / Éditeur</option>
                      <option value="admin">Administrateur</option>
                      <option value="analyst">Analyste</option>
                      <option value="viewer">Lecteur</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Statut</span>
                    <select
                      value={editingUser.status || 'active'}
                      onChange={(e) => setEditingUser({ ...editingUser, status: e.target.value as ManagedUserStatus })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="active">Actif</option>
                      <option value="invited">Invité</option>
                      <option value="suspended">Suspendu</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Forfait</span>
                    <select
                      value={editingUser.planCode || 'starter'}
                      onChange={(e) => setEditingUser({ ...editingUser, planCode: e.target.value as PlanCode })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    >
                      <option value="free">Gratuit (Free)</option>
                      <option value="starter">Starter</option>
                      <option value="professional">Professionnel</option>
                      <option value="agency">Agence</option>
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Téléphone</span>
                    <input
                      value={editingUser.phone || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, phone: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Entreprise / Organisation</span>
                    <input
                      value={editingUser.company || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, company: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="space-y-1 sm:col-span-2">
                    <span className="text-slate-600 dark:text-slate-300 font-medium">Notes internes</span>
                    <textarea
                      rows={2}
                      value={editingUser.notes || ''}
                      onChange={(e) => setEditingUser({ ...editingUser, notes: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={savingUser}
                    className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingUser ? 'Enregistrement…' : 'Enregistrer'}</span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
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
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                Compression WebP/PNG auto → Backblaze B2 · 0 base64 & 0 média dans Supabase
              </span>
            </div>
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
                    src={identityDraft.logoLightUrl || '/icon.svg'}
                    alt="Aperçu logo clair"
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
                  <span>{uploadingAsset === 'logo_light' ? 'Compression & envoi B2…' : 'Compresser & envoyer vers B2'}</span>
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
                    src={identityDraft.logoDarkUrl || '/icon.svg'}
                    alt="Aperçu logo sombre"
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
                  <span>{uploadingAsset === 'logo_dark' ? 'Compression & envoi B2…' : 'Compresser & envoyer vers B2'}</span>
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
                <div className="h-20 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 flex items-center justify-center gap-3 p-2">
                  <img
                    src={identityDraft.faviconUrl || '/icon.svg'}
                    alt="Aperçu favicon"
                    className="w-10 h-10 object-contain rounded"
                  />
                  <span className="text-[11px] text-slate-500">URL Backblaze B2</span>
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
                  <span>{uploadingAsset === 'favicon' ? 'Compression & envoi B2…' : 'Compresser & envoyer vers B2'}</span>
                  <input
                    type="file"
                    accept="image/png,image/x-icon,image/jpeg,image/webp"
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

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingIdentity}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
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
              <span className="font-medium text-slate-700 dark:text-slate-300">Langue par défaut</span>
              <select
                value={settingsDraft.defaultLanguage}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, defaultLanguage: e.target.value as Lang })}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="fr">Français</option>
                <option value="en">English</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 dark:text-slate-300">Devise principale</span>
              <select
                value={settingsDraft.currency}
                onChange={(e) =>
                  setSettingsDraft({ ...settingsDraft, currency: e.target.value as GeneralSettingsConfig['currency'] })
                }
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
                <option value="XOF">XOF (FCFA)</option>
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
              { key: 'autoTrackingDefault', label: 'Activer automatiquement la vérification du script sur les nouveaux sites' },
              { key: 'cookieConsentBanner', label: 'Afficher l’information de respect de la vie privée' },
              { key: 'announcementEnabled', label: 'Afficher une bannière d’annonce globale' },
              { key: 'maintenanceMode', label: 'Activer le mode maintenance' },
            ].map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-4 rounded-xl border border-slate-100 dark:border-slate-800 px-4 py-3 cursor-pointer">
                <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean((settingsDraft as unknown as Record<string, boolean>)[item.key])}
                  onChange={(e) => setSettingsDraft({ ...settingsDraft, [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
            ))}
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

            <div className="flex justify-end pt-2">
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
          <div className="overflow-x-auto">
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
                    <td className="py-3 px-4 text-right">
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
          featureFlags={featureFlags}
          creditTransactions={creditTransactions}
          paymentTransactions={paymentTransactions}
          adminAuditLogs={adminAuditLogs}
          adaptersStatus={adaptersStatus}
          onRefresh={onRefresh}
        />
      )}
    </div>
  );
};
