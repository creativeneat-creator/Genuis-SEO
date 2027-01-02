import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Compass,
  CreditCard,
  Database,
  Download,
  FileText,
  GitCompare,
  Globe,
  HardDrive,
  Layers,
  LayoutDashboard,
  Link2,
  Palette,
  Plug,
  Radar,
  RefreshCw,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Store,
  Swords,
  Trash2,
  User,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import type { AgencyClient, Lang, ManagedUserRecord, SiteRecord } from '../../shared/types';
import { api } from '../lib/api';
import { getDict, type ViewId } from '../lib/i18n';

interface CommandPaletteProps {
  open: boolean;
  lang: Lang;
  isAdmin?: boolean;
  isAgency?: boolean;
  agencyClients?: AgencyClient[];
  hasActiveAgencyClient?: boolean;
  managedUsers?: ManagedUserRecord[];
  hasActiveAdminAccount?: boolean;
  canViewModule?: (id: ViewId) => boolean;
  sites: SiteRecord[];
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
  onSelectSite: (siteId: string) => void;
  onSelectAgencyClient?: (clientId: string) => void;
  onSelectAdminAccount?: (userId: string) => void;
  onRunAudit: () => void;
  onPruneStorage: () => void;
}

interface CommandItem {
  id: string;
  group: string;
  label: string;
  subtitle?: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export function CommandPalette({
  open,
  lang,
  isAdmin = false,
  isAgency = false,
  agencyClients = [],
  hasActiveAgencyClient = false,
  managedUsers = [],
  hasActiveAdminAccount = false,
  canViewModule,
  sites,
  onClose,
  onNavigate,
  onSelectSite,
  onSelectAgencyClient,
  onSelectAdminAccount,
  onRunAudit,
  onPruneStorage,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const t = getDict(lang);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && open) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const items = useMemo<CommandItem[]>(() => {
    const modulesGroup = lang === 'fr' ? 'Modules' : 'Modules';
    const sitesGroup = lang === 'fr' ? 'Sites actifs' : 'Active sites';
    const actionsGroup = lang === 'fr' ? 'Actions rapides' : 'Quick actions';

    const moduleDefs: Array<{ id: string; viewId: ViewId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
      { id: 'v_overview', viewId: 'overview', label: t.nav.overview, icon: LayoutDashboard },
      { id: 'v_analytics', viewId: 'analytics', label: t.nav.analytics, icon: BarChart3 },
      { id: 'v_searchControl', viewId: 'searchControl', label: t.nav.searchControl, icon: Compass },
      { id: 'v_comparator', viewId: 'comparator', label: t.nav.comparator, icon: GitCompare },
      { id: 'v_innovations', viewId: 'innovations', label: t.nav.innovations, icon: Sparkles },
      { id: 'v_competitors', viewId: 'competitors', label: t.nav.competitors, icon: Swords },
      { id: 'v_surveillance', viewId: 'surveillance', label: t.nav.surveillance, icon: Radar },
      { id: 'v_audit', viewId: 'audit', label: t.nav.audit, icon: ShieldCheck },
      { id: 'v_keywords', viewId: 'keywords', label: t.nav.keywords, icon: Search },
      { id: 'v_media', viewId: 'media', label: t.nav.media, icon: HardDrive },
      { id: 'v_intel', viewId: 'intelligence', label: t.nav.intelligence, icon: Bot },
      { id: 'v_spec', viewId: 'specialty', label: t.nav.specialty, icon: Store },
      { id: 'v_int', viewId: 'integrations', label: t.nav.integrations, icon: Link2 },
      { id: 'v_explorer', viewId: 'explorer', label: t.nav.explorer, icon: Compass },
      ...(isAdmin && !isAgency ? [] : []),
    ];

    const list: CommandItem[] = [];

    if (isAdmin) {
      const adminGroup = lang === 'fr' ? 'Administration Plateforme' : 'Platform Administration';
      const accountsGroup = lang === 'fr' ? 'Inspecter un compte' : 'Inspect an account';
      list.push(
        { id: 'ad_home', group: adminGroup, label: t.nav.adminHome, icon: ShieldCheck, action: () => onNavigate('adminHome') },
        { id: 'ad_users', group: adminGroup, label: t.nav.adminUsers, icon: Users, action: () => onNavigate('adminUsers') },
        { id: 'ad_sites', group: adminGroup, label: t.nav.adminSites, icon: Layers, action: () => onNavigate('adminSites') },
        { id: 'ad_billing', group: adminGroup, label: t.nav.adminBilling, icon: CreditCard, action: () => onNavigate('adminBilling') },
        { id: 'ad_identity', group: adminGroup, label: t.nav.adminIdentity, icon: Palette, action: () => onNavigate('adminIdentity') },
        { id: 'ad_pages', group: adminGroup, label: t.nav.adminPages, icon: FileText, action: () => onNavigate('adminPages') },
        { id: 'ad_ext', group: adminGroup, label: t.nav.adminExtensions, icon: Plug, action: () => onNavigate('adminExtensions') },
        { id: 'ad_settings', group: adminGroup, label: t.nav.adminSettings, icon: Settings, action: () => onNavigate('adminSettings') }
      );
      if (onSelectAdminAccount) {
        for (const u of managedUsers) {
          const Icon = u.role === 'agency' ? Building2 : u.role === 'admin' || u.role === 'owner' ? Shield : User;
          list.push({
            id: `ac_${u.id}`,
            group: accountsGroup,
            label: u.fullName || u.email,
            subtitle: `${u.role} · ${u.assignedSiteIds?.length ?? u.sitesCount ?? 0} site(s) · ${u.email}`,
            icon: Icon,
            action: () => onSelectAdminAccount(u.id),
          });
        }
      }
    }

    if (isAgency) {
      const agencyGroup = lang === 'fr' ? 'Espace Agence' : 'Agency Workspace';
      const clientsGroup = lang === 'fr' ? 'Ouvrir un client' : 'Open a client';
      list.push(
        { id: 'ag_home', group: agencyGroup, label: t.nav.agencyHome, icon: Building2, action: () => onNavigate('agencyHome') },
        { id: 'ag_clients', group: agencyGroup, label: t.nav.agencyClients, icon: Users, action: () => onNavigate('agencyClients') },
        { id: 'ag_billing', group: agencyGroup, label: t.nav.agencyBilling, icon: FileText, action: () => onNavigate('agencyBilling') },
        { id: 'ag_team', group: agencyGroup, label: t.nav.agencyTeam, icon: UserCog, action: () => onNavigate('agencyTeam') },
        { id: 'ag_branding', group: agencyGroup, label: t.nav.agencyBranding, icon: Palette, action: () => onNavigate('agencyBranding') }
      );
      if (onSelectAgencyClient) {
        for (const c of agencyClients) {
          list.push({
            id: `cl_${c.id}`,
            group: clientsGroup,
            label: c.clientName,
            subtitle: `${c.assignedSiteIds?.length || 0} site(s) · ${c.contactEmail || c.companyLegalName || ''}`.trim(),
            icon: Building2,
            action: () => onSelectAgencyClient(c.id),
          });
        }
      }
    }

    if ((!isAgency || hasActiveAgencyClient) && (!isAdmin || hasActiveAdminAccount)) {
      list.push(
        ...moduleDefs
          .filter((m) => m.viewId !== 'admin' && (!canViewModule || canViewModule(m.viewId)))
          .map((m) => ({
            id: m.id,
            group: modulesGroup,
            label: m.label,
            icon: m.icon,
            action: () => onNavigate(m.viewId),
          }))
      );
    }

    list.push(
      {
        id: 'a_audit',
        group: actionsGroup,
        label: lang === 'fr' ? 'Lancer un audit SEO réel' : 'Run real SEO audit',
        icon: RefreshCw,
        action: onRunAudit,
      },
      {
        id: 'a_prune',
        group: actionsGroup,
        label: lang === 'fr' ? 'Nettoyer les anciennes données temporaires (> 7j)' : 'Clean old temporary data (> 7d)',
        icon: Trash2,
        action: onPruneStorage,
      },
      {
        id: 'a_wp',
        group: actionsGroup,
        label: lang === 'fr' ? 'Télécharger le plugin WordPress V1.1 (.zip)' : 'Download WordPress plugin V1.1 (.zip)',
        icon: Download,
        action: () => {
          api.downloadVerifiedZip('/api/wordpress/download', 'genuis-seo-connector-1.1.0.zip').catch(() => {});
        },
      }
    );

    if ((!isAgency || hasActiveAgencyClient) && (!isAdmin || hasActiveAdminAccount)) {
      for (const s of sites) {
        list.push({
          id: `s_${s.id}`,
          group: sitesGroup,
          label: s.siteName,
          subtitle: `${s.normalizedDomain} · ${s.seoScore}/100`,
          icon: Globe,
          action: () => onSelectSite(s.id),
        });
      }
    }

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q)
    );
  }, [agencyClients, canViewModule, hasActiveAdminAccount, hasActiveAgencyClient, isAdmin, isAgency, lang, managedUsers, onNavigate, onPruneStorage, onRunAudit, onSelectAdminAccount, onSelectAgencyClient, onSelectSite, query, sites, t.nav]);

  if (!open) return null;

  const grouped = new Map<string, CommandItem[]>();
  for (const item of items) {
    const arr = grouped.get(item.group) || [];
    arr.push(item);
    grouped.set(item.group, arr);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-start justify-center sm:pt-[10vh] px-0 sm:px-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.common.searchCommand}
        className="gseo-sheet-in w-full max-w-xl rounded-t-3xl sm:rounded-2xl border-t sm:border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden max-h-[84dvh] sm:max-h-[75vh] pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.searchCommand}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <button
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label={t.common.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-3">
          {items.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-500">{t.common.noData}</p>
          ) : (
            [...grouped.entries()].map(([group, groupItems]) => (
              <div key={group}>
                <p className="px-3 py-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">{group}</p>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          item.action();
                          onClose();
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] rounded-xl text-left hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{item.label}</p>
                            {item.subtitle && (
                              <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">{item.subtitle}</p>
                            )}
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
