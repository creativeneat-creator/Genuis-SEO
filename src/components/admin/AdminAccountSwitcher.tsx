import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  Plus,
  Search,
  Shield,
  User,
} from 'lucide-react';
import type { Lang, ManagedUserRecord, ManagedUserRole } from '../../../shared/types';

interface AdminAccountSwitcherProps {
  lang: Lang;
  accounts: ManagedUserRecord[];
  activeAccount: ManagedUserRecord | null;
  onSelectAccount: (userId: string) => void;
  onExitAccount: () => void;
  onNewAccount: () => void;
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

export function AdminAccountSwitcher({
  lang,
  accounts,
  activeAccount,
  onSelectAccount,
  onExitAccount,
  onNewAccount,
}: AdminAccountSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'agency'>('all');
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
    return accounts.filter((a) => {
      if (roleFilter === 'agency' && a.role !== 'agency') return false;
      if (roleFilter === 'user' && a.role === 'agency') return false;
      if (!q) return true;
      return (
        a.fullName.toLowerCase().includes(q) ||
        a.email.toLowerCase().includes(q) ||
        (a.company || '').toLowerCase().includes(q)
      );
    });
  }, [accounts, query, roleFilter]);

  const activeInitial = activeAccount
    ? (activeAccount.fullName || activeAccount.email || 'U').slice(0, 1).toUpperCase()
    : null;
  const activeSiteCount = activeAccount
    ? activeAccount.assignedSiteIds?.length ?? activeAccount.sitesCount ?? 0
    : 0;

  return (
    <div ref={wrapRef} className="relative px-3 pb-2">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          setQuery('');
        }}
        className={`w-full rounded-xl border px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
          activeAccount
            ? 'border-indigo-300/80 dark:border-indigo-600/50 bg-indigo-50/70 dark:bg-indigo-950/30 hover:bg-indigo-50 dark:hover:bg-indigo-950/50'
            : 'border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 hover:border-indigo-400 dark:hover:border-indigo-600'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {activeAccount ? (
            <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white font-bold text-xs shrink-0 shadow-sm">
              {activeInitial}
            </div>
          ) : (
            <div className="w-7 h-7 rounded-lg bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-slate-500 dark:text-slate-400 shrink-0">
              <User className="w-3.5 h-3.5" />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
              {activeAccount
                ? activeAccount.fullName || activeAccount.email
                : lang === 'fr'
                  ? 'Inspecter un compte…'
                  : 'Inspect an account…'}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
              {activeAccount
                ? `${roleLabel(activeAccount.role, lang)} · ${activeSiteCount} ${lang === 'fr' ? 'site(s)' : 'site(s)'}`
                : `${accounts.length} ${lang === 'fr' ? 'compte(s) plateforme' : 'platform account(s)'}`}
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute left-3 right-3 mt-1.5 z-50 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden">
          <div className="p-2 border-b border-slate-100 dark:border-slate-800 space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={lang === 'fr' ? 'Utilisateur, agence, e-mail…' : 'User, agency, email…'}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { id: 'all', label: lang === 'fr' ? 'Tous' : 'All' },
                  { id: 'user', label: lang === 'fr' ? 'Users' : 'Users' },
                  { id: 'agency', label: lang === 'fr' ? 'Agences' : 'Agencies' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setRoleFilter(f.id)}
                  className={`h-6 rounded-md text-[10px] font-semibold transition-colors ${
                    roleFilter === f.id
                      ? 'bg-indigo-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto gseo-scroll p-1.5 space-y-0.5">
            {activeAccount && (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onExitAccount();
                }}
                className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40 transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span>{lang === 'fr' ? 'Vue globale Admin' : 'Admin Overview'}</span>
              </button>
            )}

            {filtered.length === 0 ? (
              <p className="px-2.5 py-4 text-center text-[11px] text-slate-500">
                {lang === 'fr' ? 'Aucun compte trouvé' : 'No account found'}
              </p>
            ) : (
              filtered.map((a) => {
                const selected = activeAccount?.id === a.id;
                const count = a.assignedSiteIds?.length ?? a.sitesCount ?? 0;
                const Icon = a.role === 'agency' ? Building2 : a.role === 'admin' || a.role === 'owner' ? Shield : User;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onSelectAccount(a.id);
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                      selected
                        ? 'bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-200'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-md text-[10px] font-bold flex items-center justify-center shrink-0 ${
                          a.role === 'agency'
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                            : a.role === 'admin' || a.role === 'owner'
                              ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                              : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3 h-3" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium truncate">{a.fullName || a.email}</p>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                          {roleLabel(a.role, lang)} · {count} site(s) · {a.planCode}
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
                onNewAccount();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'fr' ? 'Nouveau compte' : 'New account'}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
