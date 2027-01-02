import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Ban,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Eye,
  Filter,
  Globe,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Phone,
  Plus,
  Save,
  Search,
  Shield,
  ShieldCheck,
  Tag,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminAuditEntry,
  ManagedUserRecord,
  ManagedUserRole,
  ManagedUserStatus,
  PlanCode,
  SiteRecord,
  TestAccountsAvailability,
  UserModulePermissions,
} from '../../../shared/types';
import {
  CONTINENTS,
  getCountriesGroupedByContinent,
  getCountryByCode,
  getCurrencyByCode,
  getLanguageByCode,
  WORLD_CURRENCIES,
  WORLD_LANGUAGES,
} from '../../../shared/worldData';
import { api } from '../../lib/api';
import { useLocale } from '../../lib/locale';
import { TestAccountsToggleCard } from '../admin/TestAccountsToggleCard';

interface AdminUsersPanelProps {
  users: ManagedUserRecord[];
  sites: SiteRecord[];
  adminAuditLogs: AdminAuditEntry[];
  onRefresh: () => void;
  onNotify: (msg: string, isError?: boolean) => void;
  lang?: 'fr' | 'en';
  currentActorEmail?: string;
  onTestAccountsUpdated?: (availability?: TestAccountsAvailability) => void;
  onOpenAccountCockpit?: (userId: string) => void;
  autoOpenNewUserToken?: number;
}

const ROLE_OPTIONS: Array<{ value: ManagedUserRole; label: string; color: string }> = [
  { value: 'owner', label: 'Propriétaire', color: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200' },
  { value: 'admin', label: 'Administrateur', color: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-200' },
  { value: 'agency', label: 'Agence (non-admin)', color: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200' },
  { value: 'editor', label: 'Éditeur', color: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-200' },
  { value: 'analyst', label: 'Analyste', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  { value: 'viewer', label: 'Lecteur', color: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' },
];

const STATUS_OPTIONS: Array<{ value: ManagedUserStatus; label: string; color: string }> = [
  { value: 'active', label: 'Actif', color: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200' },
  { value: 'invited', label: 'Invité', color: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-200' },
  { value: 'suspended', label: 'Suspendu', color: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200' },
];

const PLAN_OPTIONS: Array<{ value: PlanCode; label: string }> = [
  { value: 'free', label: 'Gratuit' },
  { value: 'starter', label: 'Starter' },
  { value: 'professional', label: 'Professionnel' },
  { value: 'agency', label: 'Agence' },
];

const PERMISSION_META: Array<{ key: keyof UserModulePermissions; label: string; desc: string }> = [
  { key: 'analytics', label: 'Analytics & Trafic', desc: 'Accès aux tableaux de bord et courbes.' },
  { key: 'searchControl', label: 'Search Control', desc: 'Indexation, GSC et couvertures.' },
  { key: 'audits', label: 'Audits & Crawler', desc: 'Lancement d’audits et rapports SEO.' },
  { key: 'mediaStudio', label: 'Studio & Médias Cloud', desc: 'Upload, compression et alt-text.' },
  { key: 'wordpress', label: 'WordPress & Connecteurs', desc: 'Synchro CMS et webhooks.' },
  { key: 'competitors', label: 'Veille & Concurrents', desc: 'Analyse concurrentielle et SERP.' },
  { key: 'exports', label: 'Exports CSV / PDF', desc: 'Téléchargement des données.' },
  { key: 'billing', label: 'Facturation & Forfaits', desc: 'Crédits et paiements.' },
  { key: 'apiAccess', label: 'Accès API / Tokens', desc: 'Clés API et intégrations externes.' },
  { key: 'adminAccess', label: 'Centre Admin', desc: 'Administration globale plateforme.' },
];

function defaultPermissionsForRole(role: ManagedUserRole): UserModulePermissions {
  if (role === 'owner' || role === 'admin') {
    return {
      analytics: true,
      searchControl: true,
      audits: true,
      mediaStudio: true,
      wordpress: true,
      competitors: true,
      exports: true,
      billing: true,
      apiAccess: true,
      adminAccess: true,
    };
  }
  if (role === 'agency') {
    return {
      analytics: true,
      searchControl: true,
      audits: true,
      mediaStudio: true,
      wordpress: true,
      competitors: true,
      exports: true,
      billing: true,
      apiAccess: true,
      adminAccess: false, // STRICT: Agence ≠ Admin
    };
  }
  if (role === 'editor') {
    return {
      analytics: true,
      searchControl: true,
      audits: true,
      mediaStudio: true,
      wordpress: true,
      competitors: true,
      exports: true,
      billing: false,
      apiAccess: false,
      adminAccess: false,
    };
  }
  if (role === 'analyst') {
    return {
      analytics: true,
      searchControl: true,
      audits: true,
      mediaStudio: false,
      wordpress: false,
      competitors: true,
      exports: true,
      billing: false,
      apiAccess: false,
      adminAccess: false,
    };
  }
  return {
    analytics: true,
    searchControl: false,
    audits: false,
    mediaStudio: false,
    wordpress: false,
    competitors: false,
    exports: false,
    billing: false,
    apiAccess: false,
    adminAccess: false,
  };
}

function getInitials(name: string): string {
  const parts = (name || '?').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || parts[0]?.[1] || '')).toUpperCase() || '?';
}

function formatDateShort(iso?: string): string {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch {
    return iso.slice(0, 10);
  }
}

export function AdminUsersPanel({
  users,
  sites,
  adminAuditLogs,
  onRefresh,
  onNotify,
  lang = 'fr',
  currentActorEmail,
  onTestAccountsUpdated,
  onOpenAccountCockpit,
  autoOpenNewUserToken = 0,
}: AdminUsersPanelProps) {
  const { currency: detectedCurrency } = useLocale();
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterPlan, setFilterPlan] = useState<string>('all');
  const [filterContinent, setFilterContinent] = useState<string>('all');
  const [filterLanguage, setFilterLanguage] = useState<string>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (autoOpenNewUserToken > 0) {
      setCreateOpen(true);
    }
  }, [autoOpenNewUserToken]);
  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    role: 'editor' as ManagedUserRole,
    status: 'active' as ManagedUserStatus,
    planCode: 'starter' as PlanCode,
    company: '',
    phone: '',
    countryCode: 'BJ',
    preferredLanguage: 'fr',
    preferredCurrency: 'XOF',
    creditsBalance: 250,
    notes: '',
  });

  const [activeUserId, setActiveUserId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'identity' | 'permissions' | 'billing' | 'sites' | 'security'>('identity');
  const [draft, setDraft] = useState<ManagedUserRecord | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [savingDetail, setSavingDetail] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewUser, setPreviewUser] = useState<ManagedUserRecord | null>(null);

  const groupedCountries = useMemo(() => getCountriesGroupedByContinent(lang), [lang]);
  const sortedLanguages = useMemo(
    () => [...WORLD_LANGUAGES].sort((a, b) => Number(b.builtIn) - Number(a.builtIn) || a.name.localeCompare(b.name)),
    []
  );

  const kpis = useMemo(() => {
    const active = users.filter((u) => u.status === 'active').length;
    const invited = users.filter((u) => u.status === 'invited').length;
    const suspended = users.filter((u) => u.status === 'suspended').length;
    const with2fa = users.filter((u) => u.twoFactorEnabled).length;
    const totalCredits = users.reduce((sum, u) => sum + (Number(u.creditsBalance) || 0), 0);
    return { total: users.length, active, invited, suspended, with2fa, totalCredits };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      const cMeta = getCountryByCode(u.countryCode);
      const userContinent = u.continent || cMeta?.continent || '';
      if (filterRole !== 'all' && u.role !== filterRole) return false;
      if (filterStatus !== 'all' && u.status !== filterStatus) return false;
      if (filterPlan !== 'all' && u.planCode !== filterPlan) return false;
      if (filterContinent !== 'all' && userContinent !== filterContinent) return false;
      if (filterLanguage !== 'all' && (u.preferredLanguage || 'fr') !== filterLanguage) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.company || '').toLowerCase().includes(q) ||
        (u.city || '').toLowerCase().includes(q) ||
        (u.countryCode || '').toLowerCase().includes(q) ||
        (cMeta?.nameFr || '').toLowerCase().includes(q) ||
        (u.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [users, search, filterRole, filterStatus, filterPlan, filterContinent, filterLanguage]);

  const allFilteredSelected = filteredUsers.length > 0 && filteredUsers.every((u) => selectedIds.includes(u.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredUsers.map((u) => u.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const openUserDetail = (u: ManagedUserRecord) => {
    const cMeta = getCountryByCode(u.countryCode);
    setActiveUserId(u.id);
    setDetailTab('identity');
    setConfirmDeleteId(null);
    setTagInput('');
    setDraft({
      ...u,
      continent: u.continent || cMeta?.continent || 'africa',
      countryCode: u.countryCode || 'BJ',
      preferredLanguage: u.preferredLanguage || cMeta?.lang || 'fr',
      preferredCurrency: u.preferredCurrency || cMeta?.currency || detectedCurrency || 'XOF',
      creditsBalance: u.creditsBalance ?? 250,
      maxSitesQuota: u.maxSitesQuota ?? 5,
      monthlyAuditQuota: u.monthlyAuditQuota ?? 50,
      storageQuotaMb: u.storageQuotaMb ?? 500,
      billingCycle: u.billingCycle || 'monthly',
      twoFactorEnabled: Boolean(u.twoFactorEnabled),
      forcePasswordReset: Boolean(u.forcePasswordReset),
      emailVerified: u.emailVerified !== undefined ? u.emailVerified : true,
      accountLocked: Boolean(u.accountLocked),
      assignedSiteIds: u.assignedSiteIds ? [...u.assignedSiteIds] : [],
      permissions: { ...defaultPermissionsForRole(u.role), ...(u.permissions || {}) },
      tags: u.tags ? [...u.tags] : [],
    });
  };

  const closeDetail = () => {
    setActiveUserId(null);
    setDraft(null);
    setConfirmDeleteId(null);
  };

  const handleSaveDetail = async () => {
    if (!draft || !activeUserId) return;
    if (draft.avatarUrl && (/^data:/i.test(draft.avatarUrl.trim()) || draft.avatarUrl.includes(';base64,'))) {
      onNotify('Les images base64 sont interdites. Utilisez une URL ou un fichier stocké dans le cloud.', true);
      return;
    }
    setSavingDetail(true);
    try {
      const res = await api.updateManagedUser(activeUserId, draft);
      onNotify(
        res.syncWarning
          ? `Profil enregistré localement, mais sync Supabase : ${res.syncWarning}`
          : `Profil de ${draft.fullName} enregistré avec succès.`,
        Boolean(res.syncWarning)
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde du profil.', true);
    } finally {
      setSavingDetail(false);
    }
  };

  const handleDuplicate = async (userId: string) => {
    try {
      const res = await api.duplicateManagedUser(userId);
      onNotify(
        res.syncWarning
          ? `Compte dupliqué (${res.user.email}), mais sync Supabase : ${res.syncWarning}`
          : `Compte dupliqué : ${res.user.email}`,
        Boolean(res.syncWarning)
      );
      await Promise.resolve(onRefresh());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Impossible de dupliquer ce compte.', true);
    }
  };

  const handleDelete = async (userId: string) => {
    try {
      const res = await api.deleteManagedUser(userId);
      onNotify(
        res.syncWarning
          ? `Utilisateur supprimé localement, mais sync Supabase : ${res.syncWarning}`
          : 'Utilisateur supprimé.',
        Boolean(res.syncWarning)
      );
      closeDetail();
      setSelectedIds((prev) => prev.filter((id) => id !== userId));
      await Promise.resolve(onRefresh());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la suppression.', true);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.fullName.trim() || !newUser.email.trim()) {
      onNotify('Nom complet et email requis.', true);
      return;
    }
    setCreating(true);
    try {
      const cMeta = getCountryByCode(newUser.countryCode);
      const res = await api.createManagedUser({
        ...newUser,
        continent: cMeta?.continent,
        creditsBalance: Number(newUser.creditsBalance) || 0,
      });
      onNotify(
        res.syncWarning
          ? `Utilisateur ${newUser.fullName} créé localement, mais sync Supabase : ${res.syncWarning}`
          : `Utilisateur ${newUser.fullName} créé.`,
        Boolean(res.syncWarning)
      );
      setCreateOpen(false);
      setNewUser({
        fullName: '',
        email: '',
        role: 'editor',
        status: 'active',
        planCode: 'starter',
        company: '',
        phone: '',
        countryCode: 'BJ',
        preferredLanguage: 'fr',
        preferredCurrency: 'XOF',
        creditsBalance: 250,
        notes: '',
      });
      await Promise.resolve(onRefresh());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de la création.', true);
    } finally {
      setCreating(false);
    }
  };

  const handleBulkAction = async (patch: { status?: ManagedUserStatus; planCode?: PlanCode }) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await api.bulkUpdateManagedUsers(selectedIds, patch);
      onNotify(
        res.syncWarning
          ? `${res.updatedCount} compte(s) mis à jour localement, mais sync Supabase : ${res.syncWarning}`
          : `${res.updatedCount} compte(s) mis à jour.`,
        Boolean(res.syncWarning)
      );
      setSelectedIds([]);
      await Promise.resolve(onRefresh());
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur lors de l’action groupée.', true);
    } finally {
      setBulkBusy(false);
    }
  };

  const exportCsv = (subset?: ManagedUserRecord[]) => {
    const rowsSource = subset && subset.length > 0 ? subset : filteredUsers;
    const headers = ['ID', 'Nom', 'Email', 'Rôle', 'Statut', 'Forfait', 'Pays', 'Ville', 'Langue', 'Devise', 'Crédits', 'Sites', '2FA', 'Créé le'];
    const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [
      headers.join(','),
      ...rowsSource.map((u) =>
        [
          u.id,
          u.fullName,
          u.email,
          u.role,
          u.status,
          u.planCode,
          u.countryCode || '',
          u.city || '',
          u.preferredLanguage || '',
          u.preferredCurrency || '',
          u.creditsBalance ?? 0,
          u.sitesCount,
          u.twoFactorEnabled ? 'Oui' : 'Non',
          u.createdAt,
        ]
          .map(esc)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `genuis-users-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotify(`${rowsSource.length} profil(s) exportés en CSV.`);
  };

  const addTag = () => {
    if (!draft) return;
    const clean = tagInput.trim().slice(0, 32);
    if (!clean) return;
    const nextTags = Array.from(new Set([...(draft.tags || []), clean])).slice(0, 12);
    setDraft({ ...draft, tags: nextTags });
    setTagInput('');
  };

  const userLogs = useMemo(() => {
    if (!draft) return [];
    const needle = draft.email.toLowerCase();
    return adminAuditLogs.filter(
      (l) => l.actor.toLowerCase().includes(needle) || l.diffSummary.toLowerCase().includes(needle)
    );
  }, [adminAuditLogs, draft]);

  const roleBadge = (role: ManagedUserRole) => ROLE_OPTIONS.find((r) => r.value === role) || ROLE_OPTIONS[2];
  const statusBadge = (status: ManagedUserStatus) => STATUS_OPTIONS.find((s) => s.value === status) || STATUS_OPTIONS[0];

  return (
    <div className="space-y-4">
      {/* KPI Summary Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total comptes', value: kpis.total, accent: 'text-slate-900 dark:text-white' },
          { label: 'Actifs', value: kpis.active, accent: 'text-emerald-600 dark:text-emerald-400' },
          { label: 'Invités', value: kpis.invited, accent: 'text-amber-600 dark:text-amber-400' },
          { label: 'Suspendus', value: kpis.suspended, accent: 'text-rose-600 dark:text-rose-400' },
          { label: '2FA activé', value: kpis.with2fa, accent: 'text-indigo-600 dark:text-indigo-400' },
          { label: 'Crédits cumulés', value: kpis.totalCredits.toLocaleString('fr-FR'), accent: 'text-violet-600 dark:text-violet-400' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3"
          >
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">{kpi.label}</p>
            <p className={`text-lg font-extrabold mt-0.5 tabular-nums ${kpi.accent}`}>{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Quick Test Accounts Enable / Disable Control */}
      <TestAccountsToggleCard
        lang={lang}
        compact
        currentActorEmail={currentActorEmail}
        onNotify={(msg, ok) => onNotify(msg, ok === false)}
        onUpdated={(_nextMap, availability) => {
          onTestAccountsUpdated?.(availability);
          void Promise.resolve(onRefresh());
        }}
      />

      {/* Preview as User Banner */}
      {previewUser && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <Eye className="w-4 h-4 shrink-0" />
            <span>
              <strong>Aperçu en tant que :</strong> {previewUser.fullName} ({previewUser.email}) — Rôle{' '}
              <strong>{roleBadge(previewUser.role).label}</strong> · Forfait{' '}
              <strong>{previewUser.planCode}</strong> · Langue{' '}
              <strong>{(previewUser.preferredLanguage || 'fr').toUpperCase()}</strong> · Devise{' '}
              <strong>{previewUser.preferredCurrency || detectedCurrency || 'XOF'}</strong> ·{' '}
              {(previewUser.assignedSiteIds?.length ?? previewUser.sitesCount)} site(s)
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenAccountCockpit && (
              <button
                type="button"
                onClick={() => onOpenAccountCockpit(previewUser.id)}
                className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold cursor-pointer"
              >
                {lang === 'fr' ? 'Ouvrir son tableau de bord' : 'Open workspace'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPreviewUser(null)}
              className="px-2.5 py-1 rounded-lg bg-amber-200/80 hover:bg-amber-300 text-amber-900 text-xs font-semibold cursor-pointer"
            >
              Quitter l’aperçu
            </button>
          </div>
        </div>
      )}

      {/* Search, Filters & Actions */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher nom, email, société, ville, pays, tag…"
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => exportCsv(selectedIds.length ? users.filter((u) => selectedIds.includes(u.id)) : undefined)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Export CSV{selectedIds.length ? ` (${selectedIds.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer"
            >
              <UserPlus className="w-3.5 h-3.5" />
              Nouvel utilisateur
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Filter className="w-3.5 h-3.5 text-slate-400 mr-1" />
          <select
            value={filterRole}
            onChange={(e) => setFilterRole(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tous les rôles</option>
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>{r.label}</option>
            ))}
          </select>
          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tous les statuts</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
          <select
            value={filterPlan}
            onChange={(e) => setFilterPlan(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tous les forfaits</option>
            {PLAN_OPTIONS.map((p) => (
              <option key={p.value} value={p.value}>{p.label}</option>
            ))}
          </select>
          <select
            value={filterContinent}
            onChange={(e) => setFilterContinent(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Tous les continents</option>
            {CONTINENTS.map((c) => (
              <option key={c.id} value={c.id}>{c.nameFr}</option>
            ))}
          </select>
          <select
            value={filterLanguage}
            onChange={(e) => setFilterLanguage(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
          >
            <option value="all">Toutes les langues</option>
            {sortedLanguages.filter((l) => l.builtIn).map((l) => (
              <option key={l.code} value={l.code}>{l.nativeName} ({l.code.toUpperCase()})</option>
            ))}
          </select>
          {(filterRole !== 'all' || filterStatus !== 'all' || filterPlan !== 'all' || filterContinent !== 'all' || filterLanguage !== 'all' || search) && (
            <button
              type="button"
              onClick={() => {
                setFilterRole('all');
                setFilterStatus('all');
                setFilterPlan('all');
                setFilterContinent('all');
                setFilterLanguage('all');
                setSearch('');
              }}
              className="px-2 py-1 text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
            >
              Réinitialiser
            </button>
          )}
        </div>

        {/* Bulk Action Bar */}
        {selectedIds.length > 0 && (
          <div className="rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-indigo-900 dark:text-indigo-200">
              {selectedIds.length} sélectionné(s)
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction({ status: 'active' })}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                Activer
              </button>
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => void handleBulkAction({ status: 'suspended' })}
                className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
              >
                Suspendre
              </button>
              <select
                disabled={bulkBusy}
                defaultValue=""
                onChange={(e) => {
                  const val = e.target.value as PlanCode;
                  if (val) void handleBulkAction({ planCode: val });
                  e.target.value = '';
                }}
                className="px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-[11px] font-semibold text-slate-800 dark:text-slate-100"
              >
                <option value="">Changer forfait…</option>
                {PLAN_OPTIONS.map((p) => (
                  <option key={p.value} value={p.value}>{p.label}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
              >
                Annuler
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Users Table (Cards on mobile, Table on desktop) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800 max-h-[480px] overflow-y-auto gseo-scroll">
          {filteredUsers.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
              <Users className="w-6 h-6 mx-auto mb-2 opacity-40" />
              Aucun utilisateur ne correspond à ces filtres.
            </div>
          ) : (
            filteredUsers.map((u) => {
              const rb = roleBadge(u.role);
              const sb = statusBadge(u.status);
              const cMeta = getCountryByCode(u.countryCode);
              const checked = selectedIds.includes(u.id);
              return (
                <div
                  key={`mu-${u.id}`}
                  onClick={() => openUserDetail(u)}
                  className={`p-4 flex items-start gap-3 active:bg-slate-50 dark:active:bg-slate-800/60 transition-colors cursor-pointer ${
                    checked ? 'bg-indigo-50/50 dark:bg-indigo-950/30' : ''
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onClick={(e) => e.stopPropagation()}
                    onChange={() => toggleSelectOne(u.id)}
                    className="mt-2 rounded border-slate-300 text-indigo-600 shrink-0"
                    aria-label={`Sélectionner ${u.fullName}`}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{u.fullName}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</p>
                      </div>
                      <span className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
                        {rb.label}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5">
                      <span>{sb.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{cMeta ? cMeta.nameFr : u.countryCode || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono uppercase">{u.planCode}</span>
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden md:block overflow-x-auto gseo-scroll max-h-[420px]">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
              <tr>
                <th className="py-3 px-3 w-9">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAll}
                    className="rounded border-slate-300 text-indigo-600"
                    aria-label="Tout sélectionner"
                  />
                </th>
                <th className="py-3 px-3">Utilisateur</th>
                <th className="py-3 px-3">Rôle & Statut</th>
                <th className="py-3 px-3">Pays · Langue · Devise</th>
                <th className="py-3 px-3">Forfait & Crédits</th>
                <th className="py-3 px-3">Sites & Sécurité</th>
                <th className="py-3 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-slate-500 dark:text-slate-400">
                    <Users className="w-6 h-6 mx-auto mb-2 opacity-40" />
                    Aucun utilisateur ne correspond à ces filtres.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const rb = roleBadge(u.role);
                  const sb = statusBadge(u.status);
                  const cMeta = getCountryByCode(u.countryCode);
                  const lMeta = getLanguageByCode(u.preferredLanguage || cMeta?.lang || 'fr');
                  const curMeta = getCurrencyByCode(u.preferredCurrency || cMeta?.currency || detectedCurrency || 'XOF');
                  const checked = selectedIds.includes(u.id);
                  return (
                    <tr
                      key={u.id}
                      onClick={() => openUserDetail(u)}
                      className={`hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 transition-colors cursor-pointer ${
                        checked ? 'bg-indigo-50/60 dark:bg-indigo-950/30' : ''
                      }`}
                    >
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelectOne(u.id)}
                          className="rounded border-slate-300 text-indigo-600"
                          aria-label={`Sélectionner ${u.fullName}`}
                        />
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5 min-w-[200px]">
                          {u.avatarUrl ? (
                            <img
                              src={u.avatarUrl}
                              alt={u.fullName}
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-full bg-indigo-100 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-200 font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(u.fullName)}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white truncate">{u.fullName}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{u.email}</div>
                            {(u.jobTitle || u.company) && (
                              <div className="text-[10px] text-slate-400 truncate">
                                {[u.jobTitle, u.company].filter(Boolean).join(' · ')}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${rb.color}`}>{rb.label}</span>
                          <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${sb.color}`}>{sb.label}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">
                          {cMeta ? cMeta.nameFr : u.countryCode || '—'}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {lMeta.code.toUpperCase()} · {curMeta.code} ({curMeta.symbol})
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold capitalize text-slate-800 dark:text-slate-200">{u.planCode}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {(u.creditsBalance ?? 250).toLocaleString('fr-FR')} crédits
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-slate-700 dark:text-slate-300 font-medium">
                          {u.assignedSiteIds?.length ?? u.sitesCount} / {u.maxSitesQuota ?? 5} sites
                        </div>
                        <div className="flex items-center gap-1.5 mt-0.5">
                          {u.twoFactorEnabled && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                              <ShieldCheck className="w-3 h-3" /> 2FA
                            </span>
                          )}
                          {u.accountLocked && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-rose-600 dark:text-rose-400">
                              <Lock className="w-3 h-3" /> Bloqué
                            </span>
                          )}
                          {!u.twoFactorEnabled && !u.accountLocked && (
                            <span className="text-[10px] text-slate-400">Standard</span>
                          )}
                        </div>
                      </td>
                      <td
                        className="py-3 px-3 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1.5">
                          {onOpenAccountCockpit && (
                            <button
                              type="button"
                              onClick={() => onOpenAccountCockpit(u.id)}
                              className="px-2.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-semibold cursor-pointer"
                            >
                              {lang === 'fr' ? 'Ouvrir' : 'Open'}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openUserDetail(u)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-indigo-100 dark:hover:bg-indigo-900/50 text-slate-700 dark:text-slate-200 text-[11px] font-semibold cursor-pointer"
                          >
                            Détails & Édition
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create User Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
          onClick={() => setCreateOpen(false)}
        >
          <form
            onSubmit={handleCreateUser}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-600" />
                Créer un nouvel utilisateur
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Nom complet *</label>
                <input
                  required
                  value={newUser.fullName}
                  onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Email *</label>
                <input
                  required
                  type="email"
                  value={newUser.email}
                  onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Rôle</label>
                <select
                  value={newUser.role}
                  onChange={(e) => setNewUser({ ...newUser, role: e.target.value as ManagedUserRole })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Forfait</label>
                <select
                  value={newUser.planCode}
                  onChange={(e) => setNewUser({ ...newUser, planCode: e.target.value as PlanCode })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {PLAN_OPTIONS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="font-semibold text-slate-700 dark:text-slate-300">Pays (classé par continent)</label>
                <select
                  value={newUser.countryCode}
                  onChange={(e) => {
                    const code = e.target.value;
                    const c = getCountryByCode(code);
                    setNewUser({
                      ...newUser,
                      countryCode: code,
                      preferredLanguage: c?.lang || newUser.preferredLanguage,
                      preferredCurrency: c?.currency || newUser.preferredCurrency,
                    });
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {groupedCountries.map(({ continent, countries }) => (
                    <optgroup key={continent.id} label={lang === 'fr' ? continent.nameFr : continent.nameEn}>
                      {countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {lang === 'fr' ? c.nameFr : c.nameEn} ({c.code}) — {c.currency}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Langue préférée</label>
                <select
                  value={newUser.preferredLanguage}
                  onChange={(e) => setNewUser({ ...newUser, preferredLanguage: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {sortedLanguages.map((l) => (
                    <option key={l.code} value={l.code}>{l.nativeName} — {l.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Devise</label>
                <select
                  value={newUser.preferredCurrency}
                  onChange={(e) => setNewUser({ ...newUser, preferredCurrency: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                >
                  {WORLD_CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>{c.code} ({c.symbol}) — {c.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Société</label>
                <input
                  value={newUser.company}
                  onChange={(e) => setNewUser({ ...newUser, company: e.target.value })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-700 dark:text-slate-300">Crédits initiaux</label>
                <input
                  type="number"
                  min={0}
                  value={newUser.creditsBalance}
                  onChange={(e) => setNewUser({ ...newUser, creditsBalance: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {creating ? 'Création…' : 'Créer le compte'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full 5-Tab User Detail & Edit Modal */}
      {draft && activeUserId && (
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center bg-slate-950/65 backdrop-blur-sm p-3 sm:p-5"
          onClick={closeDetail}
        >
          <div
            className="w-full max-w-4xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {draft.avatarUrl ? (
                  <img
                    src={draft.avatarUrl}
                    alt={draft.fullName}
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-12 h-12 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white font-extrabold text-base flex items-center justify-center shrink-0">
                    {getInitials(draft.fullName)}
                  </div>
                )}
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base font-extrabold text-slate-900 dark:text-white truncate">{draft.fullName}</h3>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${roleBadge(draft.role).color}`}>
                      {roleBadge(draft.role).label}
                    </span>
                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${statusBadge(draft.status).color}`}>
                      {statusBadge(draft.status).label}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {draft.email} · ID <span className="font-mono">{draft.id}</span>
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setPreviewUser(draft);
                    closeDetail();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-semibold cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                  Aperçu
                </button>
                <button
                  type="button"
                  onClick={() => void handleDuplicate(draft.id)}
                  title="Dupliquer"
                  className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="p-2 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                  aria-label="Fermer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Modal Tabs */}
            <div className="px-5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
              {[
                { id: 'identity' as const, label: 'Identité & Localisation', icon: MapPin },
                { id: 'permissions' as const, label: 'Rôle & Permissions', icon: Shield },
                { id: 'billing' as const, label: 'Forfait, Crédits & Quotas', icon: CreditCard },
                { id: 'sites' as const, label: 'Sites & Activité', icon: Activity },
                { id: 'security' as const, label: 'Sécurité & Notes', icon: KeyRound },
              ].map((t) => {
                const Icon = t.icon;
                const active = detailTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-3 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              {detailTab === 'identity' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Nom complet</label>
                    <input
                      value={draft.fullName}
                      onChange={(e) => setDraft({ ...draft, fullName: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Mail className="w-3 h-3" /> Email
                    </label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">URL Avatar (Cloud / HTTPS)</label>
                    <input
                      value={draft.avatarUrl || ''}
                      onChange={(e) => setDraft({ ...draft, avatarUrl: e.target.value })}
                      placeholder="https://... ou /api/storage/b2/public/..."
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Building2 className="w-3 h-3" /> Société
                    </label>
                    <input
                      value={draft.company || ''}
                      onChange={(e) => setDraft({ ...draft, company: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Poste / Fonction</label>
                    <input
                      value={draft.jobTitle || ''}
                      onChange={(e) => setDraft({ ...draft, jobTitle: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Phone className="w-3 h-3" /> Téléphone
                    </label>
                    <input
                      value={draft.phone || ''}
                      onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">WhatsApp</label>
                    <input
                      value={draft.whatsapp || ''}
                      onChange={(e) => setDraft({ ...draft, whatsapp: e.target.value })}
                      placeholder="+229 ..."
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Globe className="w-3 h-3" /> Pays (classé par continent — 237 pays & territoires)
                    </label>
                    <select
                      value={draft.countryCode || 'BJ'}
                      onChange={(e) => {
                        const code = e.target.value;
                        const c = getCountryByCode(code);
                        setDraft({
                          ...draft,
                          countryCode: code,
                          continent: c?.continent || draft.continent,
                          preferredLanguage: c?.lang || draft.preferredLanguage,
                          preferredCurrency: c?.currency || draft.preferredCurrency,
                        });
                      }}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {groupedCountries.map(({ continent, countries }) => (
                        <optgroup key={continent.id} label={lang === 'fr' ? continent.nameFr : continent.nameEn}>
                          {countries.map((c) => (
                            <option key={c.code} value={c.code}>
                              {lang === 'fr' ? c.nameFr : c.nameEn} ({c.code}) · {c.dialCode} · {c.currency}
                            </option>
                          ))}
                        </optgroup>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Ville</label>
                    <input
                      value={draft.city || ''}
                      onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Adresse complète</label>
                    <input
                      value={draft.address || ''}
                      onChange={(e) => setDraft({ ...draft, address: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Fuseau horaire</label>
                    <input
                      value={draft.timezone || ''}
                      onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}
                      placeholder="Africa/Porto-Novo"
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Langue préférée</label>
                    <select
                      value={draft.preferredLanguage || 'fr'}
                      onChange={(e) => setDraft({ ...draft, preferredLanguage: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {sortedLanguages.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeName} — {l.name} ({l.code.toUpperCase()})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Devise préférée</label>
                    <select
                      value={draft.preferredCurrency || detectedCurrency || 'XOF'}
                      onChange={(e) => setDraft({ ...draft, preferredCurrency: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    >
                      {WORLD_CURRENCIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol}) — {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Biographie / Présentation</label>
                    <textarea
                      rows={2}
                      value={draft.bio || ''}
                      onChange={(e) => setDraft({ ...draft, bio: e.target.value })}
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {detailTab === 'permissions' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Rôle principal</label>
                      <select
                        value={draft.role}
                        onChange={(e) => {
                          const role = e.target.value as ManagedUserRole;
                          setDraft({ ...draft, role, permissions: defaultPermissionsForRole(role) });
                        }}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {ROLE_OPTIONS.map((r) => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Statut du compte</label>
                      <select
                        value={draft.status}
                        onChange={(e) => setDraft({ ...draft, status: e.target.value as ManagedUserStatus })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {STATUS_OPTIONS.map((s) => (
                          <option key={s.value} value={s.value}>{s.label}</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200">Permissions granulaires par module</span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, permissions: defaultPermissionsForRole('admin') })}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Tout autoriser
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, permissions: defaultPermissionsForRole('viewer') })}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Lecture seule
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft({ ...draft, permissions: defaultPermissionsForRole(draft.role) })}
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300 text-[11px] font-semibold cursor-pointer"
                      >
                        Défaut rôle
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {PERMISSION_META.map((perm) => {
                      const enabled = Boolean(draft.permissions?.[perm.key]);
                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                            enabled
                              ? 'border-indigo-300 dark:border-indigo-800 bg-indigo-50/40 dark:bg-indigo-950/30'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40'
                          }`}
                        >
                          <div>
                            <div className="font-semibold text-slate-900 dark:text-white">{perm.label}</div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400">{perm.desc}</div>
                          </div>
                          <input
                            type="checkbox"
                            checked={enabled}
                            onChange={(e) =>
                              setDraft({
                                ...draft,
                                permissions: { ...(draft.permissions || {}), [perm.key]: e.target.checked },
                              })
                            }
                            className="mt-0.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {detailTab === 'billing' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Forfait</label>
                      <select
                        value={draft.planCode}
                        onChange={(e) => setDraft({ ...draft, planCode: e.target.value as PlanCode })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        {PLAN_OPTIONS.map((p) => (
                          <option key={p.value} value={p.value}>{p.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Cycle de facturation</label>
                      <select
                        value={draft.billingCycle || 'monthly'}
                        onChange={(e) => setDraft({ ...draft, billingCycle: e.target.value as ManagedUserRecord['billingCycle'] })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      >
                        <option value="monthly">Mensuel</option>
                        <option value="annual">Annuel</option>
                        <option value="custom">Sur mesure</option>
                      </select>
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Moyen de paiement</label>
                      <input
                        value={draft.paymentMethod || ''}
                        onChange={(e) => setDraft({ ...draft, paymentMethod: e.target.value })}
                        placeholder="FeexPay / Carte / Virement / Crypto"
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl border border-indigo-200 dark:border-indigo-900 bg-indigo-50/40 dark:bg-indigo-950/30 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">Solde de crédits Genuis</p>
                        <p className="text-2xl font-extrabold text-indigo-950 dark:text-white tabular-nums">
                          {(draft.creditsBalance ?? 0).toLocaleString('fr-FR')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {[-100, 100, 500, 1000].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() =>
                              setDraft({
                                ...draft,
                                creditsBalance: Math.max(0, (draft.creditsBalance ?? 0) + delta),
                              })
                            }
                            className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer ${
                              delta < 0
                                ? 'bg-rose-100 text-rose-800 hover:bg-rose-200 dark:bg-rose-950/60 dark:text-rose-200'
                                : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-200'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      min={0}
                      value={draft.creditsBalance ?? 0}
                      onChange={(e) => setDraft({ ...draft, creditsBalance: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full sm:w-48 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-semibold"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Quota sites max</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.maxSitesQuota ?? 5}
                        onChange={(e) => setDraft({ ...draft, maxSitesQuota: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Quota audits / mois</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.monthlyAuditQuota ?? 50}
                        onChange={(e) => setDraft({ ...draft, monthlyAuditQuota: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="font-semibold text-slate-700 dark:text-slate-300">Stockage cloud (Mo)</label>
                      <input
                        type="number"
                        min={0}
                        value={draft.storageQuotaMb ?? 500}
                        onChange={(e) => setDraft({ ...draft, storageQuotaMb: Math.max(0, Number(e.target.value) || 0) })}
                        className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'sites' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                      <p className="text-[10px] text-slate-500">Inscrit le</p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{formatDateShort(draft.createdAt)}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                      <p className="text-[10px] text-slate-500">Dernière connexion</p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{formatDateShort(draft.lastLoginAt)}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                      <p className="text-[10px] text-slate-500">Pays IP récent</p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{draft.lastIpCountry || draft.countryCode || '—'}</p>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40">
                      <p className="text-[10px] text-slate-500">Dernière édition</p>
                      <p className="font-bold text-slate-900 dark:text-white mt-0.5">{formatDateShort(draft.updatedAt)}</p>
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">
                      Sites assignés ({draft.assignedSiteIds?.length || 0} / {sites.length})
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {sites.map((site) => {
                        const assigned = (draft.assignedSiteIds || []).includes(site.id);
                        return (
                          <label
                            key={site.id}
                            className={`flex items-center justify-between gap-2 p-3 rounded-xl border cursor-pointer ${
                              assigned
                                ? 'border-indigo-400 bg-indigo-50/50 dark:bg-indigo-950/30'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/40 dark:bg-slate-950/30'
                            }`}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 dark:text-white truncate">{site.siteName}</div>
                              <div className="text-[11px] text-slate-500 truncate">{site.normalizedDomain}</div>
                            </div>
                            <input
                              type="checkbox"
                              checked={assigned}
                              onChange={(e) => {
                                const current = draft.assignedSiteIds || [];
                                const next = e.target.checked
                                  ? Array.from(new Set([...current, site.id]))
                                  : current.filter((x) => x !== site.id);
                                setDraft({ ...draft, assignedSiteIds: next, sitesCount: next.length });
                              }}
                              className="rounded border-slate-300 text-indigo-600"
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-slate-200 mb-2">Journal d’activité lié</h4>
                    {userLogs.length === 0 ? (
                      <p className="text-slate-500 dark:text-slate-400 italic">Aucune action récente enregistrée pour cet utilisateur.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {userLogs.slice(0, 12).map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 flex items-center justify-between gap-2"
                          >
                            <span className="truncate text-slate-700 dark:text-slate-300">
                              <strong className="font-mono text-[10px] mr-1.5">{log.action}</strong>
                              {log.diffSummary}
                            </span>
                            <span className="text-[10px] text-slate-400 shrink-0">{formatDateShort(log.createdAt)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {detailTab === 'security' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {[
                      {
                        key: 'twoFactorEnabled' as const,
                        label: 'Double authentification (2FA)',
                        desc: 'Exiger une validation supplémentaire.',
                        icon: ShieldCheck,
                      },
                      {
                        key: 'emailVerified' as const,
                        label: 'Email vérifié',
                        desc: 'Adresse email confirmée par l’utilisateur.',
                        icon: CheckCircle2,
                      },
                      {
                        key: 'forcePasswordReset' as const,
                        label: 'Forcer réinitialisation mot de passe',
                        desc: 'Demander un nouveau mot de passe à la prochaine connexion.',
                        icon: KeyRound,
                      },
                      {
                        key: 'accountLocked' as const,
                        label: 'Verrouiller temporairement le compte',
                        desc: 'Bloque l’accès immédiat sans supprimer les données.',
                        icon: Ban,
                      },
                    ].map((opt) => {
                      const Icon = opt.icon;
                      const checked = Boolean(draft[opt.key]);
                      return (
                        <label
                          key={opt.key}
                          className={`flex items-start justify-between gap-3 p-3.5 rounded-xl border cursor-pointer ${
                            opt.key === 'accountLocked' && checked
                              ? 'border-rose-400 bg-rose-50/50 dark:bg-rose-950/30'
                              : checked
                                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/40 dark:bg-emerald-950/20'
                                : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="flex items-start gap-2.5">
                            <Icon className="w-4 h-4 mt-0.5 text-slate-500" />
                            <div>
                              <div className="font-semibold text-slate-900 dark:text-white">{opt.label}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">{opt.desc}</div>
                            </div>
                          </div>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => setDraft({ ...draft, [opt.key]: e.target.checked })}
                            className="mt-0.5 rounded border-slate-300 text-indigo-600"
                          />
                        </label>
                      );
                    })}
                  </div>

                  {/* Tags */}
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1 mb-1.5">
                      <Tag className="w-3.5 h-3.5" /> Tags / Segments internes
                    </label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {(draft.tags || []).map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 text-[11px] font-semibold"
                        >
                          {tag}
                          <button
                            type="button"
                            onClick={() => setDraft({ ...draft, tags: (draft.tags || []).filter((t) => t !== tag) })}
                            className="hover:text-rose-600 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <input
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTag();
                          }
                        }}
                        placeholder="Ex: VIP, Agence, Partenaire…"
                        className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={addTag}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Ajouter
                      </button>
                    </div>
                  </div>

                  {/* Admin notes */}
                  <div>
                    <label className="font-semibold text-slate-700 dark:text-slate-300">Notes internes administrateur</label>
                    <textarea
                      rows={3}
                      value={draft.notes || ''}
                      onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
                      placeholder="Remarques internes, historique support, accords commerciaux…"
                      className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white"
                    />
                  </div>

                  {/* Danger zone with inline confirmation */}
                  <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="font-bold text-rose-800 dark:text-rose-200">Supprimer ce compte</p>
                      <p className="text-[11px] text-rose-700/80 dark:text-rose-300/80">Action définitive sur la liste des utilisateurs.</p>
                    </div>
                    {confirmDeleteId === draft.id ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleDelete(draft.id)}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Confirmer
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(draft.id)}
                        className="px-3 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/50 text-xs font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" /> Supprimer
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
              <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                Toutes les modifications sont enregistrées instantanément côté serveur.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={closeDetail}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Fermer
                </button>
                <button
                  type="button"
                  disabled={savingDetail}
                  onClick={() => void handleSaveDetail()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingDetail ? 'Enregistrement…' : 'Enregistrer toutes les modifications'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
