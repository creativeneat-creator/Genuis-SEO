import React, { useCallback, useEffect, useState } from 'react';
import { Check, Code2, Copy, Download, RefreshCw, ShieldCheck } from 'lucide-react';
import type { FixDeployPlatform, Lang, SiteRecord, UniversalDeployPack } from '../../../shared/types';
import { api } from '../../lib/api';

interface UniversalDeployPanelProps {
  site?: SiteRecord;
  lang: Lang;
}

const PLATFORMS: { id: FixDeployPlatform; label: string; sub: string }[] = [
  { id: 'cloudflare_worker', label: 'Cloudflare Worker', sub: 'Edge Universel' },
  { id: 'shopify', label: 'Shopify', sub: 'Liquid' },
  { id: 'webflow', label: 'Webflow', sub: 'Head Code' },
  { id: 'nextjs', label: 'Next.js / React', sub: 'App Router' },
  { id: 'nginx', label: 'Nginx', sub: 'Headers & 301' },
  { id: 'apache', label: 'Apache', sub: '.htaccess' },
  { id: 'html_gtm', label: 'HTML / GTM', sub: 'Wix, PrestaShop…' },
  { id: 'csv_json', label: 'Pack JSON', sub: 'API / CI-CD' },
];

export const UniversalDeployPanel: React.FC<UniversalDeployPanelProps> = ({ site, lang }) => {
  const [platform, setPlatform] = useState<FixDeployPlatform>('cloudflare_worker');
  const [pack, setPack] = useState<UniversalDeployPack | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const fr = lang === 'fr';

  const loadPack = useCallback(async () => {
    if (!site?.id) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.getDeployPack(site.id, platform);
      setPack(res.pack);
    } catch (err) {
      setError(err instanceof Error ? err.message : fr ? 'Impossible de générer le pack.' : 'Unable to generate pack.');
    } finally {
      setLoading(false);
    }
  }, [site?.id, platform, fr]);

  useEffect(() => {
    void loadPack();
  }, [loadPack]);

  const handleCopy = async () => {
    if (!pack?.code) return;
    try {
      await navigator.clipboard.writeText(pack.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(fr ? 'Copie automatique refusée par le navigateur.' : 'Clipboard access blocked.');
    }
  };

  const handleDownload = () => {
    if (!pack) return;
    const blob = new Blob([pack.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = pack.filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  };

  if (!site) return null;

  return (
    <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-white flex items-center gap-2">
            <Code2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>
              {fr
                ? 'Déploiement Universel Multi-Technologies'
                : 'Universal Multi-Technology Deploy Hub'}
            </span>
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {fr
              ? 'Au-delà de WordPress & Laravel, déployez vos corrections appliquées sur n’importe quelle pile technique — sans plugin propriétaire ni cloaking.'
              : 'Beyond WordPress & Laravel, deploy your applied fixes across any stack with no lock-in or cloaking.'}
          </p>
        </div>
        {pack && (
          <p className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0 whitespace-nowrap">
            {pack.appliedItemsCount} {fr ? 'correctif(s) inclus' : 'fix(es) bundled'}
          </p>
        )}
      </div>

      {/* Single-line horizontally scrollable platform picker */}
      <div className="overflow-x-auto -mx-1 px-1 pb-1">
        <div className="flex items-center gap-2 min-w-max">
          {PLATFORMS.map((p) => {
            const active = platform === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setPlatform(p.id)}
                className={`min-h-[42px] px-3.5 rounded-xl border text-left transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-teal-600 bg-teal-600 text-white'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70'
                }`}
              >
                <span className="block text-xs font-semibold">{p.label}</span>
                <span className={`block text-[10px] ${active ? 'text-teal-50' : 'text-slate-500 dark:text-slate-400'}`}>
                  {p.sub}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <p className="text-xs text-rose-700 dark:text-rose-400">{error}</p>
      )}

      {loading ? (
        <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
          <RefreshCw className="w-4 h-4 animate-spin" />
          <span>{fr ? 'Génération du pack…' : 'Generating pack…'}</span>
        </div>
      ) : pack ? (
        <div className="space-y-4">
          {pack.previewOnly && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs text-amber-900 dark:text-amber-300">
              {fr
                ? 'Aperçu de modèle : aucune correction n’est encore appliquée ou validée sur ce site. Appliquez d’abord vos correctifs dans le Centre de Réparations pour les injecter automatiquement dans ce pack.'
                : 'Template preview only: no fixes are applied or approved on this site yet. Apply fixes in the Fix Center first to bundle them into this pack.'}
            </div>
          )}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 items-stretch">
          {/* Code Preview */}
          <div className="xl:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-slate-100 overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xs text-slate-300">
                {pack.filename} · {pack.platformLabel}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-[11px] font-medium text-slate-200 whitespace-nowrap"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? (fr ? 'Copié' : 'Copied') : (fr ? 'Copier' : 'Copy')}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 min-h-[30px] px-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-[11px] font-medium text-white whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{fr ? 'Télécharger' : 'Download'}</span>
                </button>
              </div>
            </div>
            <pre className="p-4 font-mono text-[11px] sm:text-xs leading-relaxed overflow-x-auto max-h-[380px] flex-1">
              {pack.code}
            </pre>
          </div>

          {/* Install Steps + Google Compliance */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {fr ? 'Mise en place rapide' : 'Quick install steps'}
              </h3>
              <ol className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                {pack.installSteps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-[11px] font-semibold text-teal-700 dark:text-teal-400 shrink-0 mt-0.5 tabular-nums">
                      0{idx + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400 flex items-start gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>{pack.googleComplianceNote}</span>
            </div>
          </div>
        </div>
        </div>
      ) : null}
    </section>
  );
};
