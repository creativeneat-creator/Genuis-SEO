import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Bot,
  Compass,
  Database,
  Download,
  GitCompare,
  Globe,
  HardDrive,
  LayoutDashboard,
  Link2,
  Radar,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Swords,
  Trash2,
  X,
} from 'lucide-react';
import type { Lang, SiteRecord } from '../../shared/types';
import { getDict, type ViewId } from '../lib/i18n';

interface CommandPaletteProps {
  open: boolean;
  lang: Lang;
  isAdmin?: boolean;
  sites: SiteRecord[];
  onClose: () => void;
  onNavigate: (view: ViewId) => void;
  onSelectSite: (siteId: string) => void;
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
  sites,
  onClose,
  onNavigate,
  onSelectSite,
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

    const list: CommandItem[] = [
      { id: 'v_overview', group: modulesGroup, label: t.nav.overview, icon: LayoutDashboard, action: () => onNavigate('overview') },
      { id: 'v_analytics', group: modulesGroup, label: t.nav.analytics, icon: BarChart3, action: () => onNavigate('analytics') },
      { id: 'v_searchControl', group: modulesGroup, label: t.nav.searchControl, icon: Compass, action: () => onNavigate('searchControl') },
      { id: 'v_comparator', group: modulesGroup, label: t.nav.comparator, icon: GitCompare, action: () => onNavigate('comparator') },
      { id: 'v_innovations', group: modulesGroup, label: t.nav.innovations, icon: Sparkles, action: () => onNavigate('innovations') },
      { id: 'v_competitors', group: modulesGroup, label: t.nav.competitors, icon: Swords, action: () => onNavigate('competitors') },
      { id: 'v_surveillance', group: modulesGroup, label: t.nav.surveillance, icon: Radar, action: () => onNavigate('surveillance') },
      { id: 'v_audit', group: modulesGroup, label: t.nav.audit, icon: ShieldCheck, action: () => onNavigate('audit') },
      { id: 'v_keywords', group: modulesGroup, label: t.nav.keywords, icon: Search, action: () => onNavigate('keywords') },
      { id: 'v_media', group: modulesGroup, label: t.nav.media, icon: HardDrive, action: () => onNavigate('media') },
      { id: 'v_intel', group: modulesGroup, label: t.nav.intelligence, icon: Bot, action: () => onNavigate('intelligence') },
      { id: 'v_spec', group: modulesGroup, label: t.nav.specialty, icon: Store, action: () => onNavigate('specialty') },
      { id: 'v_int', group: modulesGroup, label: t.nav.integrations, icon: Link2, action: () => onNavigate('integrations') },
      ...(isAdmin ? [{ id: 'v_admin', group: modulesGroup, label: lang === 'fr' ? 'Centre Admin' : 'Admin Center', icon: Database, action: () => onNavigate('admin') }] : []),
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
        label: lang === 'fr' ? 'Télécharger le plugin WordPress V1.0 (.zip)' : 'Download WordPress plugin V1.0 (.zip)',
        icon: Download,
        action: () => {
          const link = document.createElement('a');
          link.href = '/api/wordpress/download';
          link.download = 'genuis-seo-connector-1.0.0.zip';
          link.click();
        },
      },
    ];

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

    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.subtitle || '').toLowerCase().includes(q)
    );
  }, [isAdmin, lang, onNavigate, onPruneStorage, onRunAudit, onSelectSite, query, sites, t.nav]);

  if (!open) return null;

  const grouped = new Map<string, CommandItem[]>();
  for (const item of items) {
    const arr = grouped.get(item.group) || [];
    arr.push(item);
    grouped.set(item.group, arr);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-4 bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.common.searchCommand}
        className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden"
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
