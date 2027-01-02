import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Minus,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  Lang,
  PlanConfig,
  PlatformFaqCategory,
  PlatformFaqItem,
  PublicPageSlug,
} from '../../../shared/types';
import { getEffectivePlanPricing } from '../../../shared/pricing';
import { formatMoneyConverted } from '../../../shared/worldData';
import { AutoScrollCarousel } from '../ui/AutoScrollTrack';

interface AdvantagesAndFaqSectionsProps {
  lang: Lang;
  localeCurrency: string;
  plans: PlanConfig[];
  faqs: PlatformFaqItem[];
  onOpenAuth: (mode?: 'login' | 'signup') => void;
  onOpenPublicPage?: (slug: PublicPageSlug) => void;
}

const FAQ_CATEGORIES: Array<{ id: 'all' | PlatformFaqCategory; labelFr: string; labelEn: string }> = [
  { id: 'all', labelFr: 'Toutes', labelEn: 'All' },
  { id: 'start', labelFr: 'Démarrage', labelEn: 'Getting started' },
  { id: 'seo', labelFr: 'SEO & Index', labelEn: 'SEO & Indexing' },
  { id: 'wordpress', labelFr: 'WordPress', labelEn: 'WordPress' },
  { id: 'pricing', labelFr: 'Tarifs & Agence', labelEn: 'Pricing' },
  { id: 'privacy', labelFr: 'Vie privée', labelEn: 'Privacy' },
];

type StackTier = 'solo' | 'smb' | 'agency';

const COMPARISON_ROWS: Array<{
  featureFr: string;
  featureEn: string;
  genuisFr: string;
  genuisEn: string;
  suitesFr: string;
  suitesEn: string;
  wpPluginsFr: string;
  wpPluginsEn: string;
  classicAnalyticsFr: string;
  classicAnalyticsEn: string;
}> = [
  {
    featureFr: 'Audit conforme Google Search Central & PageSpeed officiel',
    featureEn: 'Official Google Search Central & PageSpeed audit',
    genuisFr: 'Inclus',
    genuisEn: 'Included',
    suitesFr: 'Payant élevé',
    suitesEn: 'High cost',
    wpPluginsFr: 'Partiel',
    wpPluginsEn: 'Partial',
    classicAnalyticsFr: 'Non couvert',
    classicAnalyticsEn: 'Not included',
  },
  {
    featureFr: 'Pages légales, Confidentialité, Contact, Bio & Sitemap auto',
    featureEn: 'Auto legal, privacy, contact, bio & XML sitemap',
    genuisFr: 'Inclus (domaine + miroir)',
    genuisEn: 'Included (domain + mirror)',
    suitesFr: 'Non couvert',
    suitesEn: 'Not included',
    wpPluginsFr: 'Extensions séparées',
    wpPluginsEn: 'Separate plugins',
    classicAnalyticsFr: 'Non couvert',
    classicAnalyticsEn: 'Not included',
  },
  {
    featureFr: 'Analytics léger sans cookie publicitaire intrusif',
    featureEn: 'Lightweight cookie-free analytics',
    genuisFr: 'Inclus + double mesure',
    genuisEn: 'Included + dual view',
    suitesFr: 'Non couvert',
    suitesEn: 'Not included',
    wpPluginsFr: 'Non couvert',
    wpPluginsEn: 'Not included',
    classicAnalyticsFr: 'Cookies & bloqueurs',
    classicAnalyticsEn: 'Cookies & blockers',
  },
  {
    featureFr: 'Compatible WordPress ET sites hors WordPress',
    featureEn: 'Works on WordPress AND custom / SaaS sites',
    genuisFr: 'Oui, universel',
    genuisEn: 'Yes, universal',
    suitesFr: 'Oui',
    suitesEn: 'Yes',
    wpPluginsFr: 'WordPress seul',
    wpPluginsEn: 'WordPress only',
    classicAnalyticsFr: 'Oui',
    classicAnalyticsEn: 'Yes',
  },
  {
    featureFr: 'Surveillance disponibilité, SSL, DNS & erreurs UX',
    featureEn: 'Uptime, SSL, DNS & UX error sentinel',
    genuisFr: 'Inclus',
    genuisEn: 'Included',
    suitesFr: 'Outil tiers requis',
    suitesEn: 'Third-party needed',
    wpPluginsFr: 'Non couvert',
    wpPluginsEn: 'Not included',
    classicAnalyticsFr: 'Non couvert',
    classicAnalyticsEn: 'Not included',
  },
  {
    featureFr: 'Portail client marque blanche, devis & factures Agence',
    featureEn: 'White-label client portal, quotes & invoices',
    genuisFr: 'Inclus (Agence)',
    genuisEn: 'Included (Agency)',
    suitesFr: 'Option payante',
    suitesEn: 'Paid add-on',
    wpPluginsFr: 'Non couvert',
    wpPluginsEn: 'Not included',
    classicAnalyticsFr: 'Non couvert',
    classicAnalyticsEn: 'Not included',
  },
  {
    featureFr: 'Prise en main sans jargon technique',
    featureEn: 'Plain-language guidance without jargon',
    genuisFr: 'Oui, guidé',
    genuisEn: 'Yes, guided',
    suitesFr: 'Complexe',
    suitesEn: 'Complex',
    wpPluginsFr: 'Variable',
    wpPluginsEn: 'Variable',
    classicAnalyticsFr: 'Complexe',
    classicAnalyticsEn: 'Complex',
  },
];

const ADVANTAGE_CARDS = [
  {
    num: '01',
    titleFr: 'Un seul abonnement à la place de cinq',
    titleEn: 'One subscription instead of five',
    bodyFr:
      'Regroupez audit technique, suivi de trafic, pages essentielles, veille concurrentielle et sitemap au même endroit sans empiler les factures de S***sh, A***fs ou L***tree.',
    bodyEn:
      'Combine technical audits, analytics, essential pages, competitor checks, and sitemaps in one place without stacking bills from S***sh, A***fs, or L***tree.',
  },
  {
    num: '02',
    titleFr: 'Conçu pour Google, sans promesses trompeuses',
    titleEn: 'Built for Google, without false promises',
    bodyFr:
      'Chaque règle pointe vers la documentation officielle Google Search Central : titres utiles, balises canoniques, Core Web Vitals et données structurées fidèles au contenu visible.',
    bodyEn:
      'Every check maps to official Google Search Central docs: helpful titles, canonicals, Core Web Vitals, and structured data matching visible content.',
  },
  {
    num: '03',
    titleFr: 'Kit Web automatique lié à votre domaine',
    titleEn: 'Automatic Web Kit tied to your domain',
    bodyFr:
      'Ajoutez votre site : les URL Contact, Mentions légales, Confidentialité, Sitemap XML et robots.txt s’alignent immédiatement sur votre nom de domaine.',
    bodyEn:
      'Add your site and your Contact, Legal Notice, Privacy Policy, XML Sitemap, and robots.txt links adapt immediately to your domain.',
  },
  {
    num: '04',
    titleFr: 'Double lecture analytique transparente',
    titleEn: 'Transparent dual analytics view',
    bodyFr:
      'Gardez G***4 si vous le souhaitez et croisez-le avec la mesure Genuis SEO pour repérer immédiatement les écarts liés aux bloqueurs de cookies.',
    bodyEn:
      'Keep G***4 if desired and compare it alongside Genuis SEO measurement to spot discrepancies caused by cookie blockers.',
  },
  {
    num: '05',
    titleFr: 'Au-delà de WordPress',
    titleEn: 'Beyond WordPress',
    bodyFr:
      'Contrairement à Y**st ou R*** M**h réservés à WordPress, Genuis SEO couvre également Shopify, Webflow, Next.js, Laravel et les sites sur mesure.',
    bodyEn:
      'Unlike Y**st or R*** M**h locked to WordPress, Genuis SEO also works with Shopify, Webflow, Next.js, Laravel, and custom stacks.',
  },
  {
    num: '06',
    titleFr: 'Pensé pour la sobriété et la vitesse',
    titleEn: 'Engineered for speed and low footprint',
    bodyFr:
      'Script léger compressé, caches intelligents et masquage des adresses IP : votre site reste rapide et respectueux de vos visiteurs.',
    bodyEn:
      'Tiny compressed script, smart caching, and masked IP analytics keep your site fast and privacy-conscious.',
  },
];

export const AdvantagesAndFaqSections: React.FC<AdvantagesAndFaqSectionsProps> = ({
  lang,
  localeCurrency,
  plans,
  faqs,
  onOpenAuth,
  onOpenPublicPage,
}) => {
  const isFr = lang === 'fr';
  const [tier, setTier] = useState<StackTier>('smb');
  const [faqQuery, setFaqQuery] = useState('');
  const [faqCat, setFaqCat] = useState<'all' | PlatformFaqCategory>('all');
  const [openFaqId, setOpenFaqId] = useState<string | null>(null);
  const [mobileFaqSheetIdx, setMobileFaqSheetIdx] = useState<number | null>(null);

  const matchedPlan = useMemo(() => {
    if (!plans.length) return null;
    if (tier === 'solo') return plans.find((p) => p.code === 'starter') || plans[0];
    if (tier === 'agency') return plans.find((p) => p.code === 'agency') || plans[plans.length - 1];
    return plans.find((p) => p.code === 'professional') || plans[1] || plans[0];
  }, [plans, tier]);

  const genuisMonthlyEur = matchedPlan
    ? getEffectivePlanPricing(matchedPlan, 'monthly').monthlyEquivalentEur
    : 0;

  const marketStackEur = useMemo(() => {
    if (tier === 'solo') {
      return [
        { labelFr: 'Suite SEO d’entrée (S***sh / A***fs)', labelEn: 'Entry SEO suite (S***sh / A***fs)', eur: 119 },
        { labelFr: 'Extension SEO + Sitemap (Y**st / R*** M**h)', labelEn: 'SEO plugin (Y**st / R*** M**h)', eur: 9 },
        { labelFr: 'Surveillance disponibilité & SSL (U***e)', labelEn: 'Uptime & SSL monitor (U***e)', eur: 15 },
      ];
    }
    if (tier === 'agency') {
      return [
        { labelFr: 'Suite SEO multi-projets (S***sh / A***fs)', labelEn: 'Multi-project SEO suite (S***sh / A***fs)', eur: 249 },
        { labelFr: 'Audit technique bureau (S***ing F**g)', labelEn: 'Desktop crawler (S***ing F**g)', eur: 22 },
        { labelFr: 'Portail marque blanche & devis tiers', labelEn: 'White-label portal & billing tool', eur: 79 },
        { labelFr: 'Surveillance sites & erreurs UX', labelEn: 'Uptime & UX monitoring', eur: 39 },
      ];
    }
    return [
      { labelFr: 'Suite SEO standard (S***sh / A***fs)', labelEn: 'Standard SEO suite (S***sh / A***fs)', eur: 139 },
      { labelFr: 'Extension SEO Pro (Y**st / R*** M**h)', labelEn: 'Pro SEO plugin (Y**st / R*** M**h)', eur: 15 },
      { labelFr: 'Outil page bio & formulaires (L***tree)', labelEn: 'Bio page & forms tool (L***tree)', eur: 19 },
      { labelFr: 'Surveillance SSL & disponibilité (U***e)', labelEn: 'SSL & uptime monitor (U***e)', eur: 24 },
    ];
  }, [tier]);

  const totalMarketEur = marketStackEur.reduce((acc, item) => acc + item.eur, 0);

  const visibleFaqs = useMemo(() => {
    const q = faqQuery.trim().toLowerCase();
    return faqs
      .filter((f) => f.published !== false)
      .filter((f) => (faqCat === 'all' ? true : f.category === faqCat))
      .filter((f) => {
        if (!q) return true;
        const text = `${f.questionFr} ${f.answerFr} ${f.questionEn} ${f.answerEn}`.toLowerCase();
        return text.includes(q);
      });
  }, [faqs, faqCat, faqQuery]);

  // Inject real FAQPage JSON-LD matching ONLY currently published FAQs (Google GSC-SCHEMA-01)
  useEffect(() => {
    const published = faqs.filter((f) => f.published !== false);
    if (!published.length) return;
    const id = 'genuis-dynamic-faq-jsonld';
    let el = document.getElementById(id) as HTMLScriptElement | null;
    if (!el) {
      el = document.createElement('script');
      el.id = id;
      el.type = 'application/ld+json';
      document.head.appendChild(el);
    }
    el.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: published.slice(0, 30).map((f) => ({
        '@type': 'Question',
        name: isFr ? f.questionFr : f.questionEn || f.questionFr,
        acceptedAnswer: {
          '@type': 'Answer',
          text: isFr ? f.answerFr : f.answerEn || f.answerFr,
        },
      })),
    });
  }, [faqs, isFr]);

  // Lock body scroll when mobile FAQ bottom sheet is open
  useEffect(() => {
    if (mobileFaqSheetIdx === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileFaqSheetIdx(null);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileFaqSheetIdx]);

  const activeMobileFaq =
    mobileFaqSheetIdx !== null && visibleFaqs[mobileFaqSheetIdx]
      ? visibleFaqs[mobileFaqSheetIdx]
      : null;

  return (
    <>
      {/* 1. Comparative Advantages vs Others (partially masked competitor names) */}
      <section id="avantages" className="py-16 md:py-20 px-4 lg:px-8 max-w-7xl mx-auto border-t border-slate-200/80 dark:border-slate-800/80">
        <div id="advantages" className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10 md:mb-12">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {isFr ? 'Comparatif transparent · Noms tiers partiellement masqués' : 'Transparent comparison · Third-party names partially masked'}
            </p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              {isFr ? 'Pourquoi Genuis SEO remplace plusieurs outils coûteux' : 'Why Genuis SEO replaces several costly tools'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {isFr
                ? 'Au lieu d’empiler S***sh, A***fs, G***4, Y**st, R*** M**h, S***ing F**g et U***e, centralisez l’audit conforme Google, la mesure et le Kit Web au même endroit.'
                : 'Instead of stacking S***sh, A***fs, G***4, Y**st, R*** M**h, S***ing F**g, and U***e, centralize Google-compliant audits, analytics, and your Web Kit in one workspace.'}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 w-full sm:w-auto self-start">
            {(
              [
                { id: 'solo', labelFr: 'Indépendant', labelEn: 'Solo' },
                { id: 'smb', labelFr: 'PME', labelEn: 'SMB' },
                { id: 'agency', labelFr: 'Agence', labelEn: 'Agency' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTier(opt.id)}
                className={`flex-1 sm:flex-initial min-h-[38px] px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  tier === opt.id
                    ? 'bg-white dark:bg-slate-800 text-slate-950 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-950 dark:hover:text-white'
                }`}
              >
                {isFr ? opt.labelFr : opt.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Stack Cost Estimator */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 md:gap-6 mb-10 md:mb-12 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
              <p className="text-sm font-semibold text-slate-950 dark:text-white">
                {isFr ? 'Empilement habituel d’outils séparés' : 'Typical separate tool stack'}
              </p>
              <span className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 shrink-0">
                {isFr ? 'Indicatif / mois' : 'Indicative / mo'}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {marketStackEur.map((row) => (
                <div key={row.labelFr} className="flex items-center justify-between py-2.5 sm:py-3 gap-4 text-xs sm:text-sm">
                  <span className="text-slate-700 dark:text-slate-300">{isFr ? row.labelFr : row.labelEn}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200 whitespace-nowrap">
                    ~ {formatMoneyConverted(row.eur, 'EUR', localeCurrency, lang)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-semibold">
              <span className="text-slate-600 dark:text-slate-400">
                {isFr ? 'Total cumulé / mois' : 'Combined total / mo'}
              </span>
              <span className="font-mono tabular-nums text-lg text-slate-900 dark:text-white line-through decoration-rose-500/70">
                ~ {formatMoneyConverted(totalMarketEur, 'EUR', localeCurrency, lang)}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-teal-500/40 bg-slate-950 dark:bg-slate-900 text-white p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <p className="text-xs font-medium text-teal-300">
                {isFr ? `Tout-en-un · Offre ${matchedPlan?.name || 'Genuis SEO'}` : `All-in-one · ${matchedPlan?.name || 'Genuis SEO'} plan`}
              </p>
              <p className="font-mono text-3xl sm:text-4xl font-bold tabular-nums text-white">
                {formatMoneyConverted(genuisMonthlyEur, 'EUR', localeCurrency, lang)}
                <span className="text-sm font-sans font-normal text-slate-300"> / {isFr ? 'mois' : 'mo'}</span>
              </p>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                {isFr
                  ? 'Tarif réel synchronisé depuis la grille Genuis SEO. Inclut l’audit officiel Google, le Kit Web, la mesure sans cookie et les mises à jour.'
                  : 'Live price synced from the Genuis SEO plan grid. Includes official Google audits, Web Kit, cookie-free analytics, and updates.'}
              </p>
            </div>
            <div className="flex items-center justify-between gap-3 pt-4 border-t border-white/10">
              {totalMarketEur > genuisMonthlyEur && (
                <p className="text-xs text-teal-300 font-mono tabular-nums min-w-0 truncate">
                  {isFr
                    ? `~ ${formatMoneyConverted(totalMarketEur - genuisMonthlyEur, 'EUR', localeCurrency, lang)} éco/mois`
                    : `~ ${formatMoneyConverted(totalMarketEur - genuisMonthlyEur, 'EUR', localeCurrency, lang)} saved/mo`}
                </p>
              )}
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isFr ? 'Démarrer' : 'Start free'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Auto-Scrolling Comparison Card Deck */}
        <div className="md:hidden mb-10 space-y-2.5">
          <AutoScrollCarousel
            intervalMs={3800}
            mobileItemClassName="w-[82vw] max-w-[320px]"
            desktopClassName="hidden"
            accentClassName="bg-teal-500"
            ariaLabel={isFr ? 'Comparatif détaillé mobile' : 'Mobile comparison carousel'}
          >
            {COMPARISON_ROWS.map((row) => (
              <div
                key={`cm-${row.featureFr}`}
                className="h-full rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4"
              >
                <p className="font-display text-sm font-bold text-slate-950 dark:text-white leading-snug">
                  {isFr ? row.featureFr : row.featureEn}
                </p>
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="font-semibold text-teal-700 dark:text-teal-400">Genuis SEO</span>
                    <span className="font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>{isFr ? row.genuisFr : row.genuisEn}</span>
                    </span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-500">S***sh / A***fs</span>
                    <span className="text-slate-700 dark:text-slate-300">{isFr ? row.suitesFr : row.suitesEn}</span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-500">Y**st / R*** M**h</span>
                    <span className="text-slate-700 dark:text-slate-300">{isFr ? row.wpPluginsFr : row.wpPluginsEn}</span>
                  </div>
                  <div className="py-2 flex items-center justify-between gap-2">
                    <span className="text-slate-500">G***4</span>
                    <span className="text-slate-500 dark:text-slate-400">{isFr ? row.classicAnalyticsFr : row.classicAnalyticsEn}</span>
                  </div>
                </div>
              </div>
            ))}
          </AutoScrollCarousel>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {isFr
              ? 'Les marques tierces citées de façon partiellement masquée appartiennent à leurs propriétaires respectifs.'
              : 'Partially masked third-party names belong to their respective owners.'}
          </p>
        </div>

        {/* Desktop Objective Comparison Matrix */}
        <div className="hidden md:block rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden mb-12">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs min-w-[700px]">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 pl-6 pr-4 font-semibold w-[36%]">{isFr ? 'Fonctionnalité essentielle' : 'Essential capability'}</th>
                  <th className="py-3.5 px-4 font-bold text-teal-700 dark:text-teal-400">Genuis SEO</th>
                  <th className="py-3.5 px-4 font-medium">S***sh / A***fs</th>
                  <th className="py-3.5 px-4 font-medium">Y**st / R*** M**h</th>
                  <th className="py-3.5 px-4 font-medium pr-6">G***4</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.featureFr} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40 transition-colors">
                    <td className="py-3.5 pl-6 pr-4 font-medium text-slate-800 dark:text-slate-200">
                      {isFr ? row.featureFr : row.featureEn}
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-teal-700 dark:text-teal-400">
                      <span className="inline-flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{isFr ? row.genuisFr : row.genuisEn}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                      {isFr ? row.suitesFr : row.suitesEn}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400">
                      {isFr ? row.wpPluginsFr : row.wpPluginsEn}
                    </td>
                    <td className="py-3.5 px-4 pr-6 text-slate-500 dark:text-slate-400">
                      {(isFr ? row.classicAnalyticsFr : row.classicAnalyticsEn) === (isFr ? 'Non couvert' : 'Not included') ? (
                        <span className="inline-flex items-center gap-1 text-slate-400">
                          <Minus className="w-3.5 h-3.5" />
                          <span>{isFr ? 'Non couvert' : 'Not included'}</span>
                        </span>
                      ) : (
                        <span>{isFr ? row.classicAnalyticsFr : row.classicAnalyticsEn}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-6 py-3 text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800/70">
            {isFr
              ? 'Les marques tierces citées de façon partiellement masquée appartiennent à leurs propriétaires respectifs. Les fourchettes de prix sont fournies à titre indicatif selon les catégories de services équivalents.'
              : 'Partially masked third-party names belong to their respective owners. Price ranges reflect typical indicative costs across equivalent tool categories.'}
          </p>
        </div>

        {/* 6 Editorial Advantage Items — Horizontal Auto-Scroll Carousel on mobile, grid on md+ */}
        <AutoScrollCarousel
          intervalMs={4000}
          mobileItemClassName="w-[82vw] max-w-[320px]"
          desktopClassName="md:grid md:grid-cols-2 lg:grid-cols-3 md:gap-x-8 md:gap-y-8 md:overflow-visible"
          accentClassName="bg-teal-500"
          ariaLabel={isFr ? '6 avantages clés' : '6 key advantages'}
        >
          {ADVANTAGE_CARDS.map((card) => (
            <div
              key={card.num}
              className="h-full rounded-2xl md:rounded-none border border-slate-200 dark:border-slate-800 md:border-x-0 md:border-b-0 md:border-t bg-white dark:bg-[#0F1623] md:bg-transparent md:dark:bg-transparent p-5 md:p-0 md:pt-4 space-y-2"
            >
              <p className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400 tabular-nums">{card.num}.</p>
              <h3 className="text-base font-semibold text-slate-950 dark:text-white leading-snug">
                {isFr ? card.titleFr : card.titleEn}
              </h3>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isFr ? card.bodyFr : card.bodyEn}
              </p>
            </div>
          ))}
        </AutoScrollCarousel>
      </section>

      {/* 2. Modern Dynamic FAQs — Ultra-compact Swipeable Deck + Sheet Reader on Mobile, Full Accordion on Desktop */}
      <section id="faq" className="py-14 md:py-20 px-4 lg:px-8 max-w-5xl mx-auto border-t border-slate-200/80 dark:border-slate-800/80">
        <div id="faqs" className="text-center space-y-2.5 mb-7 md:mb-10">
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {isFr ? 'Questions fréquentes · Schema FAQPage conforme Google' : 'FAQs · Google-compliant FAQPage schema'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            {isFr ? 'Tout ce que vous voulez savoir avant de démarrer' : 'Everything you need to know before getting started'}
          </h2>
        </div>

        {/* Search & Single-Line Horizontal Category Filters */}
        <div className="space-y-3 mb-6 md:mb-8">
          <div className="relative max-w-xl mx-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => {
                setFaqQuery(e.target.value);
                setMobileFaqSheetIdx(null);
              }}
              placeholder={isFr ? 'Rechercher : WordPress, tarifs, Google…' : 'Search: WordPress, pricing, Google…'}
              aria-label={isFr ? 'Rechercher dans la FAQ' : 'Search FAQs'}
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="flex flex-nowrap md:flex-wrap items-center md:justify-center gap-1.5 overflow-x-auto gseo-no-scrollbar -mx-4 px-4 md:mx-0 md:px-0 pb-0.5">
            {FAQ_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setFaqCat(cat.id);
                  setMobileFaqSheetIdx(null);
                }}
                className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  faqCat === cat.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'bg-slate-100/80 dark:bg-slate-900/60 text-slate-600 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {isFr ? cat.labelFr : cat.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* MOBILE INNOVATIVE FAQ: Compact Horizontal Swipe Deck + Slide-Up Full Answer Reader */}
        <div className="md:hidden">
          {visibleFaqs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623]">
              {isFr ? 'Aucune question ne correspond à votre recherche.' : 'No questions match your search.'}
            </div>
          ) : (
            <AutoScrollCarousel
              intervalMs={5500}
              mobileItemClassName="w-[82vw] max-w-[320px]"
              desktopClassName="hidden"
              accentClassName="bg-teal-500"
              paused={mobileFaqSheetIdx !== null}
              ariaLabel={isFr ? 'Cartes FAQ' : 'FAQ cards'}
            >
              {visibleFaqs.map((item, idx) => {
                const catMeta = FAQ_CATEGORIES.find((c) => c.id === item.category);
                const answerText = isFr ? item.answerFr : item.answerEn || item.answerFr;
                return (
                  <button
                    key={`mf-${item.id}`}
                    type="button"
                    onClick={() => setMobileFaqSheetIdx(idx)}
                    className="h-full text-left rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 flex flex-col justify-between gap-4 active:scale-[0.985] transition-transform"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono font-bold text-teal-700 dark:text-teal-400">
                          {String(idx + 1).padStart(2, '0')} · {isFr ? catMeta?.labelFr : catMeta?.labelEn}
                        </span>
                        <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      </div>
                      <h3 className="font-display text-sm font-bold text-slate-950 dark:text-white leading-snug line-clamp-2">
                        {isFr ? item.questionFr : item.questionEn || item.questionFr}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-3">
                        {answerText}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-teal-700 dark:text-teal-400 inline-flex items-center gap-1">
                      <span>{isFr ? 'Lire la réponse complète' : 'Read full answer'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                );
              })}
            </AutoScrollCarousel>
          )}
        </div>

        {/* Mobile Slide-Up FAQ Reader Sheet with Prev/Next */}
        {activeMobileFaq && mobileFaqSheetIdx !== null && (
          <div
            className="md:hidden fixed inset-0 z-50 flex flex-col justify-end"
            role="dialog"
            aria-modal="true"
            aria-label={isFr ? activeMobileFaq.questionFr : activeMobileFaq.questionEn || activeMobileFaq.questionFr}
          >
            <div
              className="fixed inset-0 bg-slate-950/55 backdrop-blur-[2px]"
              onClick={() => setMobileFaqSheetIdx(null)}
            />
            <div className="gseo-sheet-in relative z-10 max-h-[82dvh] flex flex-col rounded-t-3xl border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
              <div className="pt-3 px-5 pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0 space-y-2.5">
                <div className="w-10 h-1 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {mobileFaqSheetIdx + 1} / {visibleFaqs.length} ·{' '}
                    {isFr
                      ? FAQ_CATEGORIES.find((c) => c.id === activeMobileFaq.category)?.labelFr
                      : FAQ_CATEGORIES.find((c) => c.id === activeMobileFaq.category)?.labelEn}
                  </span>
                  <button
                    type="button"
                    onClick={() => setMobileFaqSheetIdx(null)}
                    aria-label={isFr ? 'Fermer' : 'Close'}
                    className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              <div className="p-5 overflow-y-auto gseo-scroll space-y-3">
                <h3 className="font-display text-lg font-bold text-slate-950 dark:text-white leading-snug">
                  {isFr ? activeMobileFaq.questionFr : activeMobileFaq.questionEn || activeMobileFaq.questionFr}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {isFr ? activeMobileFaq.answerFr : activeMobileFaq.answerEn || activeMobileFaq.answerFr}
                </p>
              </div>

              <div className="px-5 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={visibleFaqs.length <= 1}
                  onClick={() =>
                    setMobileFaqSheetIdx((prev) =>
                      prev === null ? 0 : (prev - 1 + visibleFaqs.length) % visibleFaqs.length
                    )
                  }
                  className="min-h-[44px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5"
                >
                  <ChevronLeft className="w-4 h-4" />
                  <span>{isFr ? 'Précédente' : 'Previous'}</span>
                </button>
                <button
                  type="button"
                  disabled={visibleFaqs.length <= 1}
                  onClick={() =>
                    setMobileFaqSheetIdx((prev) =>
                      prev === null ? 0 : (prev + 1) % visibleFaqs.length
                    )
                  }
                  className="min-h-[44px] px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <span>{isFr ? 'Suivante' : 'Next'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Desktop Accordion List */}
        <div className="hidden md:block divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
          {visibleFaqs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
              {isFr ? 'Aucune question ne correspond à votre recherche.' : 'No questions match your search.'}
            </div>
          ) : (
            visibleFaqs.map((item) => {
              const isOpen = openFaqId === item.id;
              const catMeta = FAQ_CATEGORIES.find((c) => c.id === item.category);
              return (
                <div key={item.id} className="py-1">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                    className="w-full py-4 flex items-center justify-between gap-4 text-left cursor-pointer group"
                  >
                    <div className="space-y-1">
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {isFr ? catMeta?.labelFr : catMeta?.labelEn}
                        <span aria-hidden="true"> · </span>
                        <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-400">
                          <ShieldCheck className="w-3 h-3 inline" />
                          {isFr ? 'Réponse vérifiée' : 'Verified answer'}
                        </span>
                      </p>
                      <span className="block text-sm sm:text-base font-semibold text-slate-950 dark:text-white group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors">
                        {isFr ? item.questionFr : item.questionEn || item.questionFr}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-teal-600 dark:text-teal-400' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="pb-5 pr-8 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {isFr ? item.answerFr : item.answerEn || item.answerFr}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Soft bottom CTA — Single horizontal row on mobile */}
        <div className="mt-7 md:mt-8 flex flex-col sm:flex-row items-center justify-between gap-3 sm:gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-400 text-center sm:text-left">
          <p>
            {isFr
              ? 'Une question spécifique sur votre site ?'
              : 'Have a specific question about your site?'}
          </p>
          <div className="grid grid-cols-2 sm:flex items-center gap-2 sm:gap-3 w-full sm:w-auto shrink-0">
            {onOpenPublicPage && (
              <button
                type="button"
                onClick={() => onOpenPublicPage('about')}
                className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-teal-500 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isFr ? 'En savoir plus' : 'Learn more'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer ${
                !onOpenPublicPage ? 'col-span-2' : ''
              }`}
            >
              {isFr ? 'Créer un compte' : 'Create account'}
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
