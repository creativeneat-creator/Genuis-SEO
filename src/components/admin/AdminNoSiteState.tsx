import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronDown,
  Globe,
  Link2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import type { Lang, ManagedUserRecord } from '../../../shared/types';
import { getCountriesGroupedByContinent } from '../../../shared/worldData';

interface AdminNoSiteStateProps {
  lang: Lang;
  account: ManagedUserRecord;
  onCreateSiteForAccount: (payload: {
    siteName: string;
    siteUrl: string;
    assetKind: 'website' | 'local_store' | 'landing_page' | 'domain';
    countryCode: string;
  }) => Promise<void>;
  onOpenUsersManager: () => void;
  onExitToAdmin: () => void;
}

function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed.replace(/^\/+/, '')}`;
}

export function AdminNoSiteState({
  lang,
  account,
  onCreateSiteForAccount,
  onOpenUsersManager,
  onExitToAdmin,
}: AdminNoSiteStateProps) {
  const displayName = account.fullName || account.email;
  const [siteName, setSiteName] = useState(account.company || displayName || '');
  const [siteUrl, setSiteUrl] = useState('');
  const [assetKind, setAssetKind] = useState<'website' | 'local_store' | 'landing_page'>('website');
  const [countryCode, setCountryCode] = useState(account.countryCode || 'BJ');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const normalized = normalizeUrl(siteUrl);
    if (!normalized) {
      setError(lang === 'fr' ? 'Veuillez saisir une URL publique valide.' : 'Please enter a valid public URL.');
      return;
    }
    setSaving(true);
    try {
      await onCreateSiteForAccount({
        siteName: siteName.trim() || displayName,
        siteUrl: normalized,
        assetKind,
        countryCode,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : lang === 'fr' ? 'Création impossible' : 'Creation failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto py-6">
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-sm overflow-hidden">
        <div className="p-6 sm:p-7 border-b border-slate-100 dark:border-slate-800 flex items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center shrink-0">
            <Globe className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
              {lang === 'fr'
                ? `Aucun site encore rattaché à ${displayName}`
                : `No site linked to ${displayName} yet`}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {lang === 'fr'
                ? 'Créez directement son premier site ci-dessous pour débloquer son tableau de bord complet (Analytics, Search Control, Audit, Mots-clés, etc.), ou assignez un site existant depuis Utilisateurs & Agences.'
                : 'Add their first site below to unlock the full dashboard (Analytics, Search Control, Audits, Keywords), or assign an existing site from Users & Agencies.'}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Nom du site' : 'Site name'}
              </label>
              <input
                required
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                placeholder={displayName}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'URL publique' : 'Public URL'}
              </label>
              <input
                required
                type="text"
                inputMode="url"
                value={siteUrl}
                onChange={(e) => setSiteUrl(e.target.value)}
                placeholder="exemple-client.com"
                className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3.5 text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Type' : 'Type'}
              </label>
              <div className="relative">
                <select
                  value={assetKind}
                  onChange={(e) => setAssetKind(e.target.value as 'website' | 'local_store' | 'landing_page')}
                  className="w-full min-h-[44px] appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-3.5 pr-9 text-sm text-slate-900 dark:text-white cursor-pointer"
                >
                  <option value="website">{lang === 'fr' ? 'Site web' : 'Website'}</option>
                  <option value="local_store">{lang === 'fr' ? 'Vitrine locale' : 'Local store'}</option>
                  <option value="landing_page">Landing page</option>
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                {lang === 'fr' ? 'Pays cible' : 'Target country'}
              </label>
              <div className="relative">
                <select
                  value={countryCode}
                  onChange={(e) => setCountryCode(e.target.value)}
                  className="w-full min-h-[44px] appearance-none rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pl-3.5 pr-9 text-sm text-slate-900 dark:text-white cursor-pointer"
                >
                  {getCountriesGroupedByContinent(lang).map(({ continent, countries }) => (
                    <optgroup key={continent.id} label={lang === 'fr' ? continent.nameFr : continent.nameEn}>
                      {countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {lang === 'fr' ? c.nameFr : c.nameEn} ({c.code})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-700 dark:text-rose-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onOpenUsersManager}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Assigner un site existant' : 'Assign existing site'}
              </button>
              <button
                type="button"
                onClick={onExitToAdmin}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {lang === 'fr' ? 'Retour admin' : 'Back to admin'}
              </button>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-60"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>{lang === 'fr' ? 'Création…' : 'Creating…'}</span>
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  <span>{lang === 'fr' ? 'Créer & rattacher ce site' : 'Create & link site'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
