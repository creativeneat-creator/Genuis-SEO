import React, { useEffect, useState } from 'react';
import { BrandLogo } from './BrandLogo';
import { ExplorerButton } from './ExplorerButton';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  History,
  Layers,
  Radar,
  ShieldCheck,
  Sparkles,
  WifiOff,
  Wrench,
} from 'lucide-react';
import type { Lang, SiteIdentityConfig, WordPressPackageInfo } from '../../shared/types';
import { api } from '../lib/api';
import { getBrandDisplayFlags, resolveBrandAssetUrl } from '../lib/branding';
import wpEcosystemImg from '../assets/images/wordpress_plugin_ecosystem_1797967468851.webp';

interface PublicWordPressPageProps {
  lang: Lang;
  theme?: 'light' | 'dark';
  identity?: SiteIdentityConfig;
  isAuthenticated?: boolean;
  onBackHome: () => void;
  onEnterWorkspace: () => void;
  onOpenWhatsAds?: () => void;
  onOpenGeniis?: () => void;
  onOpenExplorer?: () => void;
}

type FeatureKey = 'copilot' | 'shield' | 'timemachine' | 'migration' | 'watch';

export const PublicWordPressPage: React.FC<PublicWordPressPageProps> = ({
  lang,
  theme = 'light',
  identity,
  isAuthenticated = false,
  onBackHome,
  onEnterWorkspace,
  onOpenWhatsAds,
  onOpenGeniis,
  onOpenExplorer,
}) => {
  const { showLogo, showText } = getBrandDisplayFlags(identity);
  const activeLogo = resolveBrandAssetUrl(
    theme === 'dark'
      ? identity?.logoDarkUrl || identity?.logoLightUrl || '/icon.svg'
      : identity?.logoLightUrl || identity?.logoDarkUrl || '/icon.svg',
    identity?.updatedAt
  );
  const brandName = identity?.siteName || 'Genuis SEO';
  const [info, setInfo] = useState<(WordPressPackageInfo & { downloadUrl?: string }) | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);
  const [activeFeature, setActiveFeature] = useState<FeatureKey>('copilot');

  useEffect(() => {
    api
      .getPublicWordPressInfo()
      .then((res) => setInfo(res))
      .catch(() => {});
  }, []);

  const handleCopyHash = () => {
    if (!info?.sha256Checksum) return;
    navigator.clipboard?.writeText(info.sha256Checksum).catch(() => {});
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 1800);
  };

  const features: Record<
    FeatureKey,
    { label: string; title: string; summary: string; points: string[]; highlightMetric: string; highlightBadge: string }
  > = {
    copilot: {
      label: 'Copilote éditeur',
      title: 'Assistant d’écriture directement dans Gutenberg & Classique',
      summary:
        'Visualisez en temps réel votre aperçu Google, vos balises essentielles et votre couverture face aux concurrents sans quitter votre article.',
      points: [
        'Aperçu instantané du titre et de la description tels qu’ils apparaîtront sur Google.',
        'Alerte immédiate si un contenu est trop court face aux meilleures pages du marché.',
        'Continue de fonctionner même si votre site perd la connexion avec le service cloud.',
      ],
      highlightMetric: 'Temps réel',
      highlightBadge: 'Analyse sémantique intégrée',
    },
    shield: {
      label: 'Bouclier Bots & 404',
      title: 'Protection intelligente contre les robots indésirables & pages cassées',
      summary:
        'Identifie clairement les moteurs utiles (Google, Bing, assistants IA) des aspirateurs abusifs et repère vos liens cassés pour proposer des réparations.',
      points: [
        'Classement automatique entre moteurs légitimes et robots agressifs.',
        'Journal clair des pages introuvables (404) les plus visitées.',
        'Suggestion de redirections vers les bonnes pages pour préserver votre visibilité.',
      ],
      highlightMetric: '0 perte',
      highlightBadge: 'Redirections 301 prêtes',
    },
    timemachine: {
      label: 'Time Machine',
      title: 'Sauvegarde avant chaque modification & restauration en 1 clic',
      summary:
        'Modifiez vos pages l’esprit tranquille : une version de secours est automatiquement enregistrée avant chaque enrichissement SEO.',
      points: [
        'Historique lisible des modifications effectuées sur chaque page et article.',
        'Retour instantané à la version précédente en cas de besoin.',
        'Aucune perte de mise en page Gutenberg, Elementor ou WooCommerce.',
      ],
      highlightMetric: '1 clic',
      highlightBadge: 'Restauration instantanée',
    },
    migration: {
      label: 'Migration sans risque',
      title: 'Coexistence & simulation avant toute reprise d’extension SEO',
      summary:
        'Simulez l’import de vos réglages SEO existants pour vérifier exactement ce qui sera repris — sans rien désactiver ni écraser.',
      points: [
        'Mode « test à blanc » pour inventorier vos fiches et réglages SEO existants.',
        'Export de sauvegarde avant toute copie de données.',
        'Aucun double balisage : votre extension actuelle reste respectée.',
      ],
      highlightMetric: '100% sûr',
      highlightBadge: 'Aucune désactivation forcée',
    },
    watch: {
      label: 'Veille intégrée',
      title: 'Opportunités concurrentielles directement dans WordPress',
      summary:
        'Recevez les questions fréquentes et sections manquantes identifiées sur votre marché et enrichissez vos pages avec votre validation.',
      points: [
        'Insertion propre de sections H2, paragraphes et questions fréquentes (FAQ).',
        'Validation humaine avant toute publication sur vos pages stratégiques.',
        'Compatible avec vos pages produits, articles de blog et pages de service.',
      ],
      highlightMetric: 'Validé',
      highlightBadge: 'Enrichissement sous votre contrôle',
    },
  };

  const currentFeature = features[activeFeature];
  const version = info?.version || '1.0.0';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      <header className="sticky top-0 z-40 h-16 sm:h-20 lg:h-24 pt-safe border-b border-slate-200/90 dark:border-slate-800/90 bg-white/95 dark:bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto h-full px-3.5 sm:px-4 lg:px-8 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white min-w-0"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            {showLogo && (
              <BrandLogo
                key={`wp-${activeLogo}`}
                src={activeLogo}
                alt={brandName}
                className="h-9 sm:h-12 lg:h-16 w-auto max-w-[140px] sm:max-w-[200px] lg:max-w-[220px] rounded-md object-contain shrink-0"
              />
            )}
            {showText && <span className="truncate">{lang === 'fr' ? `Accueil ${brandName}` : `${brandName} Home`}</span>}
          </button>
          <div className="flex items-center gap-2 shrink-0">
            {onOpenExplorer && <ExplorerButton onClick={onOpenExplorer} />}
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="min-h-[38px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>
                {isAuthenticated
                  ? lang === 'fr' ? 'Ouvrir mon espace' : 'Open Workspace'
                  : lang === 'fr' ? 'Se connecter' : 'Sign in'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 lg:px-8 py-10 lg:py-14 space-y-12">
        {/* Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <p className="text-xs font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-400">
              Téléchargement libre sans inscription · Version {version}
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-slate-950 dark:text-white leading-tight">
              L’extension WordPress pensée pour protéger et faire grandir votre site
            </h1>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              Installez Genuis SEO Connector gratuitement sur votre site WordPress. Optimisez vos pages, bloquez les robots abusifs, réparez vos erreurs 404 et revenez en arrière en 1 clic — le tout compatible avec vos outils existants.
            </p>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  const fname = info?.filename || `genuis-seo-connector-${version}.zip`;
                  api
                    .downloadVerifiedZip('/api/wordpress/download', fname)
                    .catch((err) => {
                      const msg = err instanceof Error ? err.message : 'Téléchargement impossible.';
                      const box = document.getElementById('gseo-wp-dl-err');
                      if (box) box.textContent = msg;
                    });
                }}
                className="min-h-[46px] px-6 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shadow-sm"
              >
                <Download className="w-4 h-4" />
                <span>Télécharger gratuitement (.ZIP)</span>
              </button>
              <span className="text-xs text-slate-500">
                {info ? `${(info.sizeBytes / 1024).toFixed(1)} Ko · ` : ''}WordPress 5.8 à 6.7+
              </span>
              <span id="gseo-wp-dl-err" className="text-xs text-rose-600 dark:text-rose-400" />
            </div>

            {info?.sha256Checksum && (
              <details className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-3.5 py-2.5 text-xs">
                <summary className="cursor-pointer font-medium text-slate-600 dark:text-slate-400">
                  Vérifier l’intégrité du fichier téléchargé (avancé)
                </summary>
                <div className="mt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">{info.sha256Checksum}</p>
                  <button
                    type="button"
                    onClick={handleCopyHash}
                    className="min-h-[32px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 inline-flex items-center gap-1 text-[11px] font-medium shrink-0"
                  >
                    {copiedHash ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedHash ? 'Copié' : 'Copier'}</span>
                  </button>
                </div>
              </details>
            )}
          </div>

          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden shadow-sm">
              <div className="aspect-[4/3] bg-slate-100 dark:bg-slate-900 overflow-hidden">
                <img
                  src={wpEcosystemImg}
                  alt="Extension WordPress Genuis SEO Connector"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 border-t border-slate-200/70 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p className="font-semibold text-slate-900 dark:text-white">Tableau de bord unifié 6 piliers</p>
                <p>Sitemaps XML, Schema &amp; SEO local, WooCommerce &amp; redirections, score éditorial IA, bouclier bots &amp; RGPD — reliés à votre compte sans mot de passe.</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3-Step Guided Installer */}
        <section className="space-y-4">
          <h2 className="font-display text-lg sm:text-xl font-bold text-slate-950 dark:text-white">
            Installation guidée en 3 étapes
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[
              { step: '01', title: 'Télécharger l’extension', desc: 'Cliquez sur le bouton ci-dessus pour récupérer le fichier officiel prêt à l’emploi, sans création de compte.' },
              { step: '02', title: 'Activer dans WordPress', desc: 'Dans votre espace WordPress, ouvrez Extensions → Ajouter → Téléverser une extension puis activez-la.' },
              { step: '03', title: 'Relier sans mot de passe (clé dédiée)', desc: 'Collez votre Site Key, Key ID et clé secrète générée dans Intégrations → WordPress pour activer audits, veille et mises à jour sécurisées.' },
            ].map((s) => (
              <div key={s.step} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
                <span className="font-mono text-xs font-bold text-teal-600 dark:text-teal-400">{s.step}</span>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="rounded-2xl border border-teal-200/80 dark:border-teal-900/60 bg-teal-50/50 dark:bg-teal-950/20 p-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <strong className="text-teal-800 dark:text-teal-300">Inclus nativement (suite SEO avancée sans surcoût) :</strong>{' '}
            Score SEO 0–100 en direct (jusqu’à 5 mots-clés), garde Anti-Cannibalisation locale, Sitemaps XML &amp; HTML, <code className="font-mono">/llms.txt</code> &amp; <code className="font-mono">robots.txt</code>, Schema Graph &amp; Breadcrumbs, OpenGraph &amp; Twitter Cards, Redirections Regex/410/auto-slug &amp; import CSV, IndexNow instantané, Image SEO (auto alt/title &amp; CLS), WooCommerce Product Schema, <code className="font-mono">hreflang</code> Polylang/WPML, Liens internes &amp; pages orphelines, Détection Content Decay et liens suivis WhatsApp/Téléphone/QR.
          </div>
        </section>

        {/* Interactive Feature Explorer */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
          <div className="px-5 pt-5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1 overflow-x-auto">
            {([
              ['copilot', 'Copilote éditeur', Sparkles],
              ['shield', 'Bouclier Bots & 404', ShieldCheck],
              ['timemachine', 'Time Machine', History],
              ['migration', 'Migration sans risque', Wrench],
              ['watch', 'Veille intégrée', Radar],
            ] as const).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveFeature(key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  activeFeature === key
                    ? 'border-teal-600 text-teal-700 dark:text-teal-400'
                    : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-7 space-y-3">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white">{currentFeature.title}</h3>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{currentFeature.summary}</p>
              <ul className="space-y-2 pt-1">
                {currentFeature.points.map((pt) => (
                  <li key={pt} className="flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                    <span>{pt}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-6 text-center space-y-2">
                <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">{currentFeature.label}</p>
                <p className="font-mono text-4xl font-bold text-teal-600 dark:text-teal-400">{currentFeature.highlightMetric}</p>
                <p className="text-xs font-medium text-slate-800 dark:text-slate-200">{currentFeature.highlightBadge}</p>
              </div>
            </div>
          </div>
        </section>

        {/* Guarantees Strip */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <WifiOff className="w-4 h-4" />
              <span>Autonomie locale totale</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Vos titres, descriptions, redirections 301 et suivi des erreurs 404 restent actifs en permanence sur votre site, même sans abonnement actif.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <Layers className="w-4 h-4" />
              <span>Coexistence douce avec vos extensions SEO</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Détection douce sans désactivation forcée ni balises en double. Vous gardez toujours le contrôle total sur votre configuration.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-2">
            <div className="flex items-center gap-2 text-teal-700 dark:text-teal-400 text-xs font-semibold">
              <ShieldCheck className="w-4 h-4" />
              <span>Zéro ralentissement</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Extension ultra-légère pensée pour préserver la vitesse d’affichage de vos pages et le confort de vos visiteurs sur mobile.
            </p>
          </div>
        </section>

        {/* Compatibility Matrix & Changelog */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Compatible avec vos constructeurs favoris
            </h2>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(info?.compatibility || []).map((compLabel) => (
                <div key={compLabel} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="font-medium text-slate-900 dark:text-white">{compLabel}</span>
                  </div>
                  <span className="text-teal-700 dark:text-teal-400 font-medium">Compatible</span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Nouveautés &amp; historique des versions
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
        </section>

        {/* Discreet Opt-in Ecosystem Cards */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-slate-500">Optionnel · Croissance</p>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">WhatsAds — Visibilité publicitaire</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Développez votre audience locale ou monétisez votre site uniquement si vous choisissez d’activer cette passerelle.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenWhatsAds ? onOpenWhatsAds() : onEnterWorkspace())}
              className="shrink-0 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-teal-600 cursor-pointer"
              aria-label="Ouvrir WhatsAds Campaign Cockpit"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex items-start justify-between gap-4">
            <div className="space-y-1">
              <p className="text-[11px] font-medium text-slate-500">Optionnel · Automatisation</p>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Geniis — Assistants métiers</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Déléguez vos tâches récurrentes à des employés virtuels connectés en un clic et toujours sous votre validation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => (onOpenGeniis ? onOpenGeniis() : onEnterWorkspace())}
              className="shrink-0 p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-teal-600 cursor-pointer"
              aria-label="Ouvrir GENIIS — Assistants métiers"
            >
              <ExternalLink className="w-4 h-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
};
