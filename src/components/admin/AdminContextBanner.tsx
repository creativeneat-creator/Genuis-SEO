import React from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Globe,
  Settings2,
} from 'lucide-react';
import type { Lang, ManagedUserRecord, ManagedUserRole, SiteRecord } from '../../../shared/types';

interface AdminContextBannerProps {
  lang: Lang;
  account: ManagedUserRecord;
  accountSites: SiteRecord[];
  activeSiteId?: string;
  onSelectSite: (siteId: string) => void;
  onOpenUsersManager: () => void;
  onExitToAdmin: () => void;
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

export function AdminContextBanner({
  lang,
  account,
  accountSites,
  activeSiteId,
  onSelectSite,
  onOpenUsersManager,
  onExitToAdmin,
}: AdminContextBannerProps) {
  return (
    <div className="mb-4 rounded-2xl border border-indigo-200/80 dark:border-indigo-800/60 bg-gradient-to-r from-indigo-50/90 via-white to-teal-50/50 dark:from-indigo-950/30 dark:via-[#0F1623] dark:to-teal-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm">
          {(account.fullName || account.email || 'U').slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
              {lang === 'fr' ? 'Supervision du compte' : 'Inspecting account'}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {roleLabel(account.role, lang)}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {accountSites.length} {lang === 'fr' ? 'site(s)' : 'site(s)'} · {account.planCode}
            </span>
          </div>
          <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
            {account.fullName || account.email}{' '}
            {account.fullName && (
              <span className="font-normal text-xs text-slate-500 dark:text-slate-400">
                ({account.email})
              </span>
            )}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {accountSites.length > 0 && (
          <div className="relative">
            <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
            <select
              aria-label={lang === 'fr' ? 'Site du compte' : 'Account site'}
              value={activeSiteId || accountSites[0]?.id || ''}
              onChange={(e) => onSelectSite(e.target.value)}
              className="h-9 appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-8 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 cursor-pointer max-w-[210px] truncate"
            >
              {accountSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.siteName}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        )}

        <button
          type="button"
          onClick={onOpenUsersManager}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{lang === 'fr' ? 'Fiche compte' : 'Account card'}</span>
        </button>

        <button
          type="button"
          onClick={onExitToAdmin}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Retour admin' : 'Back to admin'}</span>
        </button>
      </div>
    </div>
  );
}
