import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileArchive,
  ShieldCheck,
  WifiOff,
} from 'lucide-react';
import type { Lang, WordPressPackageInfo } from '../../shared/types';
import { api } from '../lib/api';
import wpEcosystemImg from '../assets/images/wordpress_plugin_ecosystem_1797958911639.jpg';

interface PublicWordPressPageProps {
  lang: Lang;
  onBackHome: () => void;
  onEnterWorkspace: () => void;
}

export const PublicWordPressPage: React.FC<PublicWordPressPageProps> = ({
  lang,
  onBackHome,
  onEnterWorkspace,
}) => {
  const [info, setInfo] = useState<(WordPressPackageInfo & { downloadUrl?: string }) | null>(null);
  const [copiedSha, setCopiedSha] = useState(false);

  useEffect(() => {
    api
      .getPublicWordPressInfo()
      .then((res) => setInfo(res))
      .catch(() => {});
  }, []);

  const handleCopySha = () => {
    if (!info?.sha256Checksum) return;
    navigator.clipboard?.writeText(info.sha256Checksum).catch(() => {});
    setCopiedSha(true);
    setTimeout(() => setCopiedSha(false), 1800);
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-40 h-16 border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Accueil Genuis SEO' : 'Genuis SEO Home'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onEnterWorkspace}
            className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>{lang === 'fr' ? 'Ouvrir le SaaS' : 'Open Workspace'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 lg:px-8 py-10 lg:py-14 space-y-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-mono uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Distribution libre sans inscription · Version {info?.version || '4.1.0'}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white leading-tight">
              Plugin WordPress Genuis SEO Connector
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Téléchargez l’archive ZIP officielle gratuitement sans compte. Les fonctionnalités SEO locales essentielles (titres, méta-descriptions, canonical, robots, aperçu SERP, redirections 301 manuelles, journal 404, ALT manquant) fonctionnent 100 % hors ligne du SaaS.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <a
                href="/api/wordpress/download"
                download={info?.filename || 'genuis-seo-connector-4.1.0.zip'}
                className="min-h-[44px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-medium inline-flex items-center gap-2 whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger le plugin (.ZIP)</span>
              </a>
              <span className="text-xs font-mono tabular-nums text-slate-500">
                {info ? `${(info.sizeBytes / 1024).toFixed(1)} Ko` : 'Archive PHP multi-fichiers'}
              </span>
            </div>

            {info?.sha256Checksum && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="text-slate-500">Empreinte d’intégrité SHA-256</p>
                  <p className="font-mono text-slate-900 dark:text-slate-200 break-all mt-0.5">{info.sha256Checksum}</p>
                </div>
                <button
                  type="button"
                  onClick={handleCopySha}
                  className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1.5 text-xs font-medium shrink-0"
                >
                  {copiedSha ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedSha ? 'Copié' : 'Copier SHA-256'}</span>
                </button>
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-sm">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={wpEcosystemImg}
                  alt="Plugin WordPress Genuis SEO Connector"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">Tableau de bord WP unifié 3 blocs + SSO</p>
                <p>Aperçus Genuis Analytics, Search Control & Genuis Keyword avec redirection SSO 60s (aucun mot de passe stocké).</p>
              </div>
            </div>
          </div>
        </div>

        {/* Guarantees Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <WifiOff className="w-4 h-4" />
              <span>Autonomie locale totale</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Les balises titres, méta-descriptions, canonical, robots, redirections 301 manuelles et le moniteur 404 restent actifs même si votre abonnement SaaS expire ou si le serveur distant est hors ligne.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Coexistence Yoast / Rank Math</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Détection passive sans désactivation automatique ni double balisage. Assistant de migration contrôlée avec sauvegarde JSON horodatée avant écriture.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <FileArchive className="w-4 h-4" />
              <span>Passerelle Croissance / WhatsAds</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Rubrique discrète et opt-in uniquement pour développer la visibilité publicitaire ou monétiser le site sur WhatsAds. Zéro bannière intrusive, zéro trafic artificiel.
            </p>
          </div>
        </div>

        {/* Compatibility Matrix & Changelog */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Matrice de compatibilité vérifiée
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(info?.compatibility || []).map((compLabel) => (
                <div key={compLabel} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="font-medium text-slate-900 dark:text-white">{compLabel}</span>
                  </div>
                  <span className="font-mono text-teal-700 dark:text-teal-400">Compatible</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Journal des versions (Changelog)
            </h2>
            <div className="space-y-4">
              {(info?.changelog || []).map((rel) => (
                <div key={rel.version} className="space-y-1.5 pb-3 border-b last:border-b-0 border-slate-100 dark:border-slate-800">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-slate-900 dark:text-white">v{rel.version}</span>
                    <span className="font-mono text-slate-500">{rel.date}</span>
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400 list-disc pl-4">
                    {rel.highlights.map((n) => (
                      <li key={n}>{n}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
