import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Minus,
  Search,
  ShieldCheck,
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
  { id: 'start', labelFr: 'Démarrage & Simplicité', labelEn: 'Getting started' },
  { id: 'seo', labelFr: 'SEO & Indexation', labelEn: 'SEO & Indexing' },
  { id: 'wordpress', labelFr: 'WordPress & Sans code', labelEn: 'WordPress & No-code' },
  { id: 'pricing', labelFr: 'Tarifs & Agences', labelEn: 'Pricing & Agencies' },
  { id: 'privacy', labelFr: 'Confidentialité', labelEn: 'Privacy' },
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

  // Real Genuis SEO plan price for selected tier (never fabricated!)
  const matchedPlan = useMemo(() => {
    if (!plans.length) return null;
    if (tier === 'solo') return plans.find((p) => p.code === 'starter') || plans[0];
    if (tier === 'agency') return plans.find((p) => p.code === 'agency') || plans[plans.length - 1];
    return plans.find((p) => p.code === 'professional') || plans[1] || plans[0];
  }, [plans, tier]);

  const genuisMonthlyEur = matchedPlan
    ? getEffectivePlanPricing(matchedPlan, 'monthly').monthlyEquivalentEur
    : 0;

  // Transparent indicative market ranges when buying separate categories of tools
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
    return () => {
      // keep valid schema while mounted
    };
  }, [faqs, isFr]);

  return (
    <>
      {/* 1. Comparative Advantages vs Others (partially masked competitor names) */}
      <section id="advantages" className="py-20 px-4 lg:px-8 max-w-7xl mx-auto border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-12">
          <div className="space-y-3 max-w-2xl">
            <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
              {isFr ? 'Comparatif transparent · Noms tiers partiellement masqués' : 'Transparent comparison · Third-party names partially masked'}
            </p>
            <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
              {isFr ? 'Pourquoi Genuis SEO remplace plusieurs outils coûteux' : 'Why Genuis SEO replaces several costly tools'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              {isFr
                ? 'Au lieu d’empiler S***sh, A***fs, G***4, Y**st, R*** M**h, S***ing F**g et U***e, centralisez l’audit conforme Google, la mesure et le Kit Web au même endroit.'
                : 'Instead of stacking S***sh, A***fs, G***4, Y**st, R*** M**h, S***ing F**g, and U***e, centralize Google-compliant audits, analytics, and your Web Kit in one workspace.'}
            </p>
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 self-start">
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
                className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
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

        {/* Stack Cost Estimator (Real Genuis plan vs indicative market category sum) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-12 items-stretch">
          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800/80">
              <p className="text-sm font-semibold text-slate-950 dark:text-white">
                {isFr ? 'Empilement habituel d’outils séparés' : 'Typical separate tool stack'}
              </p>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {isFr ? 'Ordres de grandeur indicatifs / mois' : 'Indicative monthly ranges'}
              </span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {marketStackEur.map((row) => (
                <div key={row.labelFr} className="flex items-center justify-between py-3 gap-4 text-sm">
                  <span className="text-slate-700 dark:text-slate-300">{isFr ? row.labelFr : row.labelEn}</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-slate-200 whitespace-nowrap">
                    ~ {formatMoneyConverted(row.eur, 'EUR', localeCurrency, lang)}
                  </span>
                </div>
              ))}
            </div>
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-sm font-semibold">
              <span className="text-slate-600 dark:text-slate-400">
                {isFr ? 'Total cumulé estimé / mois' : 'Estimated combined total / mo'}
              </span>
              <span className="font-mono tabular-nums text-lg text-slate-900 dark:text-white line-through decoration-rose-500/70">
                ~ {formatMoneyConverted(totalMarketEur, 'EUR', localeCurrency, lang)}
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-2xl border border-teal-500/40 bg-slate-950 dark:bg-slate-900 text-white p-6 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <p className="text-xs font-medium text-teal-300">
                {isFr ? `Tout-en-un · Offre ${matchedPlan?.name || 'Genuis SEO'}` : `All-in-one · ${matchedPlan?.name || 'Genuis SEO'} plan`}
              </p>
              <p className="font-mono text-4xl font-bold tabular-nums text-white">
                {formatMoneyConverted(genuisMonthlyEur, 'EUR', localeCurrency, lang)}
                <span className="text-sm font-sans font-normal text-slate-300"> / {isFr ? 'mois' : 'mo'}</span>
              </p>
              <p className="text-sm text-slate-300 leading-relaxed">
                {isFr
                  ? 'Tarif réel synchronisé depuis la grille Genuis SEO. Inclut l’audit officiel Google, le Kit Web, la mesure sans cookie et les mises à jour.'
                  : 'Live price synced from the Genuis SEO plan grid. Includes official Google audits, Web Kit, cookie-free analytics, and updates.'}
              </p>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-4 border-t border-white/10">
              {totalMarketEur > genuisMonthlyEur && (
                <p className="text-xs text-teal-300 font-mono tabular-nums">
                  {isFr
                    ? `Économie estimée : ~ ${formatMoneyConverted(totalMarketEur - genuisMonthlyEur, 'EUR', localeCurrency, lang)} / mois`
                    : `Est. savings: ~ ${formatMoneyConverted(totalMarketEur - genuisMonthlyEur, 'EUR', localeCurrency, lang)} / mo`}
                </p>
              )}
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-teal-500 hover:bg-teal-400 text-slate-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{isFr ? 'Démarrer gratuitement' : 'Start free'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Clean Objective Comparison Matrix */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden mb-12">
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

        {/* 6 Crisp Editorial Advantage Items */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-8">
          {ADVANTAGE_CARDS.map((card) => (
            <div key={card.num} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <p className="font-mono text-xs text-teal-700 dark:text-teal-400 tabular-nums">{card.num}.</p>
              <h3 className="text-base font-semibold text-slate-950 dark:text-white">
                {isFr ? card.titleFr : card.titleEn}
              </h3>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                {isFr ? card.bodyFr : card.bodyEn}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 2. Modern Dynamic FAQs (synced from Admin + Schema.org FAQPage) */}
      <section id="faqs" className="py-20 px-4 lg:px-8 max-w-5xl mx-auto border-t border-slate-200/80 dark:border-slate-800/80">
        <div className="text-center space-y-3 mb-10">
          <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
            {isFr ? 'Questions fréquentes · Données structurées FAQPage conformes Google' : 'Frequently asked questions · Google-compliant FAQPage schema'}
          </p>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-950 dark:text-white [text-wrap:balance]">
            {isFr ? 'Tout ce que vous voulez savoir avant de démarrer' : 'Everything you need to know before getting started'}
          </h2>
        </div>

        {/* Search & Interactive Category Filters */}
        <div className="space-y-4 mb-8">
          <div className="relative max-w-xl mx-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={faqQuery}
              onChange={(e) => setFaqQuery(e.target.value)}
              placeholder={isFr ? 'Rechercher : WordPress, sitemap, Google, tarifs…' : 'Search: WordPress, sitemap, Google, pricing…'}
              aria-label={isFr ? 'Rechercher dans la FAQ' : 'Search FAQs'}
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/40"
            />
          </div>

          <div className="flex flex-wrap items-center justify-center gap-1.5">
            {FAQ_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setFaqCat(cat.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  faqCat === cat.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {isFr ? cat.labelFr : cat.labelEn}
              </button>
            ))}
          </div>
        </div>

        {/* Accordion List */}
        <div className="divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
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

        {/* Soft bottom CTA */}
        <div className="mt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-400">
          <p>
            {isFr
              ? 'Vous avez une question spécifique sur votre site ou votre migration ?'
              : 'Have a specific question about your site or migration?'}
          </p>
          <div className="flex items-center gap-3 shrink-0">
            {onOpenPublicPage && (
              <button
                type="button"
                onClick={() => onOpenPublicPage('about')}
                className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:border-teal-500 transition-colors whitespace-nowrap cursor-pointer"
              >
                {isFr ? 'En savoir plus' : 'Learn more'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onOpenAuth('signup')}
              className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
            >
              {isFr ? 'Créer un compte gratuit' : 'Create free account'}
            </button>
          </div>
        </div>
      </section>
    </>
  );
};
