import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CreditCard,
  Database,
  FileText,
  Globe,
  KeyRound,
  Layers,
  Palette,
  Plug,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  User,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  Lang,
  ManagedUserRecord,
  ManagedUserRole,
  PaymentTransactionRecord,
  PublicPageRecord,
  SiteIdentityConfig,
  SiteRecord,
} from '../../../shared/types';
import { formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';

type AdminSectionView =
  | 'adminUsers'
  | 'adminSites'
  | 'adminBilling'
  | 'adminIdentity'
  | 'adminPages'
  | 'adminExtensions'
  | 'adminSettings'
  | 'adminSupabase'
  | 'adminServers'
  | 'adminSecurity';

interface AdminHomeViewProps {
  lang: Lang;
  identity?: SiteIdentityConfig;
  users: ManagedUserRecord[];
  sites: SiteRecord[];
  paymentTransactions: PaymentTransactionRecord[];
  publicPages: PublicPageRecord[];
  onOpenAccount: (userId: string) => void;
  onNavigateSection: (view: AdminSectionView) => void;
  onQuickNewAccount: () => void;
}

function roleLabel(role: ManagedUserRole, lang: Lang): string {
  switch (role) {
    case 'owner':
      return lang === 'fr' ? 'Propriétaire' : 'Owner';
    case 'admin':
      return 'Admin';
    case 'agency':
      return lang === 'fr' ? 'Agence' : 'Agency';
    case 'analyst':
      return lang === 'fr' ? 'Analyste' : 'Analyst';
    case 'viewer':
      return lang === 'fr' ? 'Lecteur' : 'Viewer';
    default:
      return lang === 'fr' ? 'Utilisateur' : 'User';
  }
}

export function AdminHomeView({
  lang,
  identity,
  users,
  sites,
  paymentTransactions,
  publicPages,
  onOpenAccount,
  onNavigateSection,
  onQuickNewAccount,
}: AdminHomeViewProps) {
  const { currency } = useLocale();
  const [search, setSearch] = useState('');
  const [roleTab, setRoleTab] = useState<'all' | 'user' | 'agency' | 'admin'>('all');

  const stats = useMemo(() => {
    const activeUsers = users.filter((u) => u.status === 'active').length;
    const agenciesCount = users.filter((u) => u.role === 'agency').length;
    const authorizedSites = sites.filter((s) => s.trackingStatus === 'tracking_active').length;
    const confirmedPayments = paymentTransactions.filter((p) => p.status === 'confirmed');
    const pendingPayments = paymentTransactions.filter((p) => p.status === 'pending');
    const revenueConfirmedUsd = confirmedPayments.reduce((s, p) => s + (p.amountUsd || 0), 0);
    const revenuePendingUsd = pendingPayments.reduce((s, p) => s + (p.amountUsd || 0), 0);
    const avgScore =
      sites.length > 0
        ? Math.round(sites.reduce((sum, s) => sum + (s.seoScore || 0), 0) / sites.length)
        : 0;
    const publishedPages = publicPages.filter((p) => p.published).length;
    return {
      activeUsers,
      agenciesCount,
      authorizedSites,
      confirmedCount: confirmedPayments.length,
      pendingCount: pendingPayments.length,
      revenueConfirmedUsd,
      revenuePendingUsd,
      avgScore,
      publishedPages,
    };
  }, [paymentTransactions, publicPages, sites, users]);

  const enrichedAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users
      .filter((u) => {
        if (roleTab === 'agency' && u.role !== 'agency') return false;
        if (roleTab === 'admin' && u.role !== 'admin' && u.role !== 'owner') return false;
        if (roleTab === 'user' && (u.role === 'agency' || u.role === 'admin' || u.role === 'owner')) return false;
        if (!q) return true;
        return (
          u.fullName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          (u.company || '').toLowerCase().includes(q)
        );
      })
      .map((u) => {
        const isPriv = u.role === 'admin' || u.role === 'owner';
        const assigned = u.assignedSiteIds || [];
        const userSites =
          assigned.length > 0
            ? sites.filter((s) => assigned.includes(s.id))
            : isPriv
              ? sites
              : [];
        const avgSeo =
          userSites.length > 0
            ? Math.round(userSites.reduce((sum, s) => sum + (s.seoScore || 0), 0) / userSites.length)
            : null;
        return { user: u, sites: userSites, avgSeo };
      });
  }, [roleTab, search, sites, users]);

  const alerts = useMemo(() => {
    const list: Array<{
      id: string;
      title: string;
      subtitle: string;
      tone: 'indigo' | 'amber' | 'rose' | 'teal';
      onClick: () => void;
    }> = [];

    const pendingPay = paymentTransactions.filter((p) => p.status === 'pending');
    if (pendingPay.length > 0) {
      const pendingUsd = pendingPay.reduce((s, p) => s + (p.amountUsd || 0), 0);
      list.push({
        id: 'pending_pay',
        title:
          lang === 'fr'
            ? `${pendingPay.length} paiement(s) en attente`
            : `${pendingPay.length} pending payment(s)`,
        subtitle: formatMoneyConverted(pendingUsd, 'USD', currency, lang),
        tone: 'rose',
        onClick: () => onNavigateSection('adminBilling'),
      });
    }

    const lockedOrSuspended = users.filter((u) => u.status === 'suspended' || u.accountLocked);
    if (lockedOrSuspended.length > 0) {
      list.push({
        id: 'locked_users',
        title:
          lang === 'fr'
            ? `${lockedOrSuspended.length} compte(s) suspendu(s) ou bloqué(s)`
            : `${lockedOrSuspended.length} suspended or locked account(s)`,
        subtitle: lockedOrSuspended[0].fullName || lockedOrSuspended[0].email,
        tone: 'amber',
        onClick: () => onNavigateSection('adminUsers'),
      });
    }

    const noSiteAccount = users.find(
      (u) => u.role !== 'admin' && u.role !== 'owner' && (u.assignedSiteIds?.length || 0) === 0
    );
    if (noSiteAccount) {
      list.push({
        id: `nosite_${noSiteAccount.id}`,
        title:
          lang === 'fr'
            ? `${noSiteAccount.fullName || noSiteAccount.email} sans site`
            : `${noSiteAccount.fullName || noSiteAccount.email} has no site`,
        subtitle: lang === 'fr' ? 'Ouvrir pour créer ou rattacher un site.' : 'Open to add or link a site.',
        tone: 'indigo',
        onClick: () => onOpenAccount(noSiteAccount.id),
      });
    }

    const weakSites = sites.filter((s) => s.seoScore > 0 && s.seoScore < 60);
    if (weakSites.length > 0) {
      list.push({
        id: 'weak_seo',
        title:
          lang === 'fr'
            ? `${weakSites.length} site(s) avec score SEO < 60`
            : `${weakSites.length} site(s) scoring below 60`,
        subtitle: weakSites[0].siteName,
        tone: 'teal',
        onClick: () => onNavigateSection('adminSites'),
      });
    }

    return list.slice(0, 5);
  }, [currency, lang, onNavigateSection, onOpenAccount, paymentTransactions, sites, users]);

  return (
    <div className="space-y-6">
      {/* Executive Admin Header */}
      <section className="rounded-2xl border border-indigo-200/80 dark:border-indigo-900/50 bg-gradient-to-br from-indigo-50/90 via-white to-slate-50 dark:from-indigo-950/30 dark:via-[#0F1623] dark:to-slate-900/80 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600 flex items-center justify-center text-white shadow-sm shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
                {lang === 'fr' ? 'Tour de contrôle Plateforme' : 'Platform Command Center'}
              </p>
              <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white tracking-tight truncate">
                {identity?.siteName || 'Genuis SEO'} — {lang === 'fr' ? 'Supervision Admin' : 'Admin Overview'}
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
                {lang === 'fr'
                  ? 'Supervisez tous les utilisateurs, agences, sites et revenus. Ouvrez un compte pour inspecter son tableau de bord complet.'
                  : 'Oversee all users, agencies, sites, and revenue. Open any account to inspect their full isolated workspace.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateSection('adminBilling')}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors"
            >
              <CreditCard className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Forfaits & Paiements' : 'Plans & Billing'}</span>
            </button>
            <button
              type="button"
              onClick={onQuickNewAccount}
              className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Nouveau compte' : 'New account'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Platform KPIs */}
      <section className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Comptes actifs' : 'Active accounts'}</span>
            <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.activeUsers}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {users.length} {lang === 'fr' ? 'au total' : 'total'} · {stats.agenciesCount}{' '}
            {lang === 'fr' ? 'agence(s)' : 'agenc(ies)'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Sites plateforme' : 'Platform sites'}</span>
            <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {sites.length}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {stats.authorizedSites} {lang === 'fr' ? 'suivi(s) actif(s)' : 'active tracking'} ·{' '}
            {sites.length > 0 ? `${stats.avgScore}/100` : '—'}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Paiements confirmés' : 'Confirmed revenue'}</span>
            <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="font-display text-2xl font-bold text-slate-900 dark:text-white tabular-nums truncate">
            {formatMoneyConverted(stats.revenueConfirmedUsd, 'USD', currency, lang)}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {stats.pendingCount > 0
              ? `${formatMoneyConverted(stats.revenuePendingUsd, 'USD', currency, lang)} ${lang === 'fr' ? 'en attente' : 'pending'}`
              : `${stats.confirmedCount} ${lang === 'fr' ? 'transaction(s) validée(s)' : 'confirmed tx'}`}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>{lang === 'fr' ? 'Pages publiques' : 'Public pages'}</span>
            <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="font-display text-3xl font-bold text-slate-900 dark:text-white tabular-nums">
            {stats.publishedPages} / {publicPages.length || 4}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {lang === 'fr' ? 'À propos, Légal, Confidentialité, CGU' : 'About, Legal, Privacy, Terms'}
          </p>
        </div>
      </section>

      {/* Main Split: Accounts Directory + Platform Management & Priorities */}
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        <section className="lg:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Comptes & Agences' : 'Accounts & Agencies'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Cliquez sur « Ouvrir » pour basculer tout le tableau de bord sur les données du compte.'
                    : 'Click Open to switch the entire workspace to that account’s data.'}
                </p>
              </div>
              <div className="relative w-full sm:w-60">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={lang === 'fr' ? 'Filtrer un compte…' : 'Filter accounts…'}
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: lang === 'fr' ? `Tous (${users.length})` : `All (${users.length})` },
                  {
                    id: 'user',
                    label: lang === 'fr'
                      ? `Utilisateurs (${users.filter((u) => u.role !== 'agency' && u.role !== 'admin' && u.role !== 'owner').length})`
                      : `Users`,
                  },
                  {
                    id: 'agency',
                    label: lang === 'fr' ? `Agences (${stats.agenciesCount})` : `Agencies (${stats.agenciesCount})`,
                  },
                  {
                    id: 'admin',
                    label: `Admins (${users.filter((u) => u.role === 'admin' || u.role === 'owner').length})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setRoleTab(tab.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    roleTab === tab.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {enrichedAccounts.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-slate-100 dark:bg-slate-800 mx-auto flex items-center justify-center text-slate-400">
                <Users className="w-6 h-6" />
              </div>
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {lang === 'fr' ? 'Aucun compte trouvé.' : 'No account found.'}
              </p>
              <button
                type="button"
                onClick={onQuickNewAccount}
                className="inline-flex items-center gap-2 min-h-[40px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
              >
                <UserPlus className="w-4 h-4" />
                {lang === 'fr' ? 'Créer un compte' : 'Create account'}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[520px] overflow-y-auto gseo-scroll">
              {enrichedAccounts.map(({ user: u, sites: uSites, avgSeo }) => {
                const Icon = u.role === 'agency' ? Building2 : u.role === 'admin' || u.role === 'owner' ? Shield : User;
                const badgeTone =
                  u.role === 'agency'
                    ? 'bg-amber-500 text-white'
                    : u.role === 'admin' || u.role === 'owner'
                      ? 'bg-indigo-600 text-white'
                      : 'bg-teal-600 text-white';
                const scoreTone =
                  avgSeo === null
                    ? 'text-slate-400 bg-slate-100 dark:bg-slate-800'
                    : avgSeo >= 75
                      ? 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40'
                      : avgSeo >= 55
                        ? 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40'
                        : 'text-rose-700 bg-rose-50 dark:text-rose-300 dark:bg-rose-950/40';
                return (
                  <div
                    key={u.id}
                    className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${badgeTone}`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {u.fullName || u.email}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {roleLabel(u.role, lang)} · {u.planCode} · {uSites.length} site(s) ·{' '}
                          {(u.creditsBalance ?? 250).toLocaleString('fr-FR')} cr.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <span className={`px-2.5 py-1 rounded-lg text-xs font-semibold tabular-nums ${scoreTone}`}>
                        {avgSeo !== null ? `${avgSeo}/100` : '—'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onOpenAccount(u.id)}
                        className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
                      >
                        <span>{lang === 'fr' ? 'Ouvrir' : 'Open'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right Column: Platform Administration & Priorities */}
        <div className="space-y-5">
          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Administration Plateforme' : 'Platform Administration'}
            </h2>
            <div className="space-y-2">
              {[
                {
                  id: 'adminUsers' as const,
                  label: lang === 'fr' ? 'Utilisateurs & Agences' : 'Users & Agencies',
                  sub: `${users.length} ${lang === 'fr' ? 'compte(s)' : 'account(s)'}`,
                  icon: Users,
                },
                {
                  id: 'adminSites' as const,
                  label: lang === 'fr' ? 'Tous les sites' : 'All sites',
                  sub: `${sites.length} site(s) · ${stats.authorizedSites} ${lang === 'fr' ? 'actif(s)' : 'active'}`,
                  icon: Layers,
                },
                {
                  id: 'adminBilling' as const,
                  label: lang === 'fr' ? 'Forfaits & Paiements' : 'Plans & Payments',
                  sub: `${paymentTransactions.length} ${lang === 'fr' ? 'transaction(s)' : 'tx'}`,
                  icon: CreditCard,
                },
                {
                  id: 'adminIdentity' as const,
                  label: lang === 'fr' ? 'Identité & Logos' : 'Identity & Logos',
                  sub: identity?.siteName || 'Genuis SEO',
                  icon: Palette,
                },
                {
                  id: 'adminPages' as const,
                  label: lang === 'fr' ? 'Pages légales & À propos' : 'Legal & About pages',
                  sub: `${stats.publishedPages} / ${publicPages.length || 4} ${lang === 'fr' ? 'publiée(s)' : 'live'}`,
                  icon: FileText,
                },
                {
                  id: 'adminExtensions' as const,
                  label: lang === 'fr' ? 'Plugins & Extensions' : 'Plugins & Extensions',
                  sub: lang === 'fr' ? 'WordPress & Navigateur' : 'WordPress & Browser',
                  icon: Plug,
                },
                {
                  id: 'adminSupabase' as const,
                  label: lang === 'fr' ? 'Base de données & Sync' : 'Database & Sync',
                  sub: lang === 'fr' ? 'Synchronisation & structure cloud' : 'Cloud sync & data health',
                  icon: Database,
                },
                {
                  id: 'adminServers' as const,
                  label: lang === 'fr' ? 'Serveurs & Variables' : 'Servers & Env Vars',
                  sub: lang === 'fr' ? 'URLs, callbacks, webhooks (protégé OTP)' : 'URLs, callbacks, webhooks (OTP locked)',
                  icon: Server,
                },
                {
                  id: 'adminSecurity' as const,
                  label: lang === 'fr' ? 'Sécurité & OTP' : 'Security & OTP',
                  sub: lang === 'fr' ? 'Chiffres OTP, validité, verrou coffre' : 'OTP digits, TTL, vault lock',
                  icon: KeyRound,
                },
                {
                  id: 'adminSettings' as const,
                  label: lang === 'fr' ? 'Paramètres généraux' : 'General settings',
                  sub: lang === 'fr' ? 'Devise, langue, maintenance' : 'Currency, language, maintenance',
                  icon: Settings,
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigateSection(item.id)}
                    className="w-full p-3 rounded-xl border border-slate-200/80 dark:border-slate-800 hover:border-indigo-300 dark:hover:border-indigo-700 hover:bg-indigo-50/40 dark:hover:bg-indigo-950/20 flex items-center justify-between gap-3 text-left transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{item.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{item.sub}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {lang === 'fr' ? 'Priorités plateforme' : 'Platform priorities'}
            </h2>
            {alerts.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {lang === 'fr' ? 'Tous les indicateurs plateforme sont au vert.' : 'All platform indicators look healthy.'}
              </p>
            ) : (
              <div className="space-y-2">
                {alerts.map((al) => (
                  <button
                    key={al.id}
                    type="button"
                    onClick={al.onClick}
                    className={`w-full p-3 rounded-xl border text-left flex items-start gap-2.5 transition-opacity hover:opacity-90 ${
                      al.tone === 'rose'
                        ? 'border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                        : al.tone === 'amber'
                          ? 'border-amber-200 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200'
                          : al.tone === 'indigo'
                            ? 'border-indigo-200 dark:border-indigo-900/50 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-200'
                            : 'border-teal-200 dark:border-teal-900/50 bg-teal-50/70 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
                    }`}
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold truncate">{al.title}</p>
                      <p className="text-[11px] opacity-80 truncate">{al.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
