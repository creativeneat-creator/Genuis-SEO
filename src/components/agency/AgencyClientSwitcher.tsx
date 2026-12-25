import React, { useMemo, useRef, useState, useEffect } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  Plus,
  Search,
} from 'lucide-react';
import type { AgencyClient, Lang } from '../../../shared/types';

interface AgencyClientSwitcherProps {
  lang: Lang;
  clients: AgencyClient[];
  activeClient: AgencyClient | null;
  primaryColor?: string;
  onSelectClient: (clientId: string) => void;
  onExitClient: () => void;
  onNewClient: () => void;
}

export function AgencyClientSwitcher({
  lang,
  clients,
  activeClient,
  primaryColor = '#d97706',
  onSelectClient,
  onExitClient,
  onNewClient,
}: AgencyClientSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.clientName.toLowerCase().includes(q) ||
        (c.companyLegalName || '').toLowerCase().includes(q) ||
        (c.contactEmail || '').toLowerCase().includes(q)
    );
  }, [clients, query]);

  const activeInitial = activeClient ? activeClient.clientName.slice(0, 1).toUpperCase() : null;
  const activeSiteCount = activeClient ? activeClient.assignedSiteIds?.length || 0 : 0;

  return (
    <div ref={wrapRef} className="relative px-3 pb-2">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
          activeClient
            ? 'border-amber-300/80 dark:border-amber-600/50 bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-50 dark:hover:bg-amber-950/50'
            : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 hover:border-amber-400 dark:hover:border-amber-600'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {activeClient ? (
            <div
              className="w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm"
              style={{ backgroundColor: primaryColor }}
            >
              {activeInitial}
            </div>
          ) : (
            <div className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
              <Building2 className="w-3.5 h-3.5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {activeClient
                ? activeClient.clientName
                : lang === 'fr'
                  ? 'Choisir un client…'
                  : 'Select a client…'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {activeClient
                ? `${activeSiteCount} ${lang === 'fr' ? 'site(s) assigné(s)' : 'assigned site(s)'}`
                : `${clients.length} ${lang === 'fr' ? 'client(s) au portefeuille' : 'client(s) total'}`}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-3 right-3 mt-1.5 z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'fr' ? 'Rechercher un client…' : 'Search client…'}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto gseo-scroll p-1.5 space-y-0.5">
            {activeClient && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onExitClient();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'fr' ? 'Vue globale Agence' : 'Agency Overview'}</span>
              </button>
            )}

            {filtered.length === 0 ? (
              <p className="px-2.5 py-4 text-center text-[11px] text-slate-500">
                {lang === 'fr' ? 'Aucun client trouvé' : 'No client found'}
              </p>
            ) : (
              filtered.map((c) => {
                const selected = activeClient?.id === c.id;
                const count = c.assignedSiteIds?.length || 0;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectClient(c.id);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      selected
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-6 h-6 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[10px] font-bold flex items-center justify-center shrink-0">
                        {c.clientName.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{c.clientName}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {count} site(s) · {c.status === 'active' ? (lang === 'fr' ? 'Actif' : 'Active') : c.status}
                        </p>
                      </div>
                    </div>
                    {selected && <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />}
                  </button>
                );
              })
            )}
          </div>

          <div className="p-1.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onNewClient();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-amber-600 hover:bg-slate-800 dark:hover:bg-amber-700 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Nouveau client' : 'New client'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
