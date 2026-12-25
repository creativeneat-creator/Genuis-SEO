import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  Copy,
  Globe,
  Settings2,
} from 'lucide-react';
import type { AgencyClient, Lang, SiteRecord } from '../../../shared/types';

interface AgencyContextBannerProps {
  lang: Lang;
  client: AgencyClient;
  clientSites: SiteRecord[];
  activeSiteId?: string;
  portalUrl?: string;
  primaryColor?: string;
  onSelectSite: (siteId: string) => void;
  onOpenClients: () => void;
  onExitToAgency: () => void;
}

export function AgencyContextBanner({
  lang,
  client,
  clientSites,
  activeSiteId,
  portalUrl,
  primaryColor = '#d97706',
  onSelectSite,
  onOpenClients,
  onExitToAgency,
}: AgencyContextBannerProps) {
  const [copied, setCopied] = useState(false);

  const handleCopyPortal = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="mb-4 rounded-2xl border border-amber-200/80 dark:border-amber-800/60 bg-gradient-to-r from-amber-50/90 via-white to-teal-50/50 dark:from-amber-950/30 dark:via-[#0F1623] dark:to-teal-950/20 px-4 py-3 flex flex-wrap items-center justify-between gap-3 shadow-sm">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center text-white font-bold text-sm shrink-0 shadow-sm"
          style={{ backgroundColor: primaryColor }}
        >
          {client.clientName.slice(0, 1).toUpperCase()}
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              {lang === 'fr' ? 'Espace client actif' : 'Active client workspace'}
            </span>
            <span className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              {clientSites.length} {lang === 'fr' ? 'site(s)' : 'site(s)'}
            </span>
          </div>
          <p className="font-display font-semibold text-sm text-slate-900 dark:text-white truncate">
            {client.clientName}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {clientSites.length > 0 && (
          <div className="relative">
            <Globe className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2" />
            <select
              aria-label={lang === 'fr' ? 'Site du client' : 'Client site'}
              value={activeSiteId || clientSites[0]?.id || ''}
              onChange={(e) => onSelectSite(e.target.value)}
              className="h-9 appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 pl-8 pr-8 text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/40 cursor-pointer max-w-[210px] truncate"
            >
              {clientSites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.siteName}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
        )}

        {portalUrl && (
          <button
            type="button"
            onClick={handleCopyPortal}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
            title={lang === 'fr' ? 'Copier le lien du portail client' : 'Copy client portal link'}
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {copied
                ? lang === 'fr' ? 'Lien copié' : 'Copied'
                : lang === 'fr' ? 'Portail' : 'Portal'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenClients}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 transition-colors"
        >
          <Settings2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">{lang === 'fr' ? 'Fiche client' : 'Client card'}</span>
        </button>

        <button
          type="button"
          onClick={onExitToAgency}
          className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl bg-slate-900 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Retour agence' : 'Back to agency'}</span>
        </button>
      </div>
    </div>
  );
}
