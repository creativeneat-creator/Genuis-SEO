import React, { useState } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Compass,
  Filter,
  GitBranch,
  Globe,
  Link2,
  Loader2,
  Plus,
  Radio,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import type { Lang, SiteRecord } from '../../../shared/types';
import { api } from '../../lib/api';
import { useCopilot } from '../../lib/copilot';
import { useLocale } from '../../lib/locale';

export type AnalyticsEmptyTabId =
  | 'realtime'
  | 'world_map'
  | 'audience'
  | 'acquisition'
  | 'behavior'
  | 'conversions'
  | 'intelligence'
  | 'privacy_ga4';

interface AnalyticsEmptyStateProps {
  lang: Lang;
  section: AnalyticsEmptyTabId;
  site?: SiteRecord;
  onSiteCreated: () => void;
  onOpenScriptModal?: () => void;
  onSwitchToPrivacy?: () => void;
}

interface TabPreviewMeta {
  icon: React.FC<{ className?: string }>;
  titleFr: string;
  titleEn: string;
  descFr: string;
  descEn: string;
  hintFr: string;
  hintEn: string;
}

const TAB_META: Record<AnalyticsEmptyTabId, TabPreviewMeta> = {
  realtime: {
    icon: Activity,
    titleFr: 'Flux temps réel en veille',
    titleEn: 'Real-time feed on standby',
    descFr: 'Vos visiteurs actifs, pages consultées et passages de robots apparaîtront ici à la seconde.',
    descEn: 'Active visitors, viewed pages, and bot crawls will appear here live.',
    hintFr: 'En attente de signal en direct',
    hintEn: 'Waiting for live signal',
  },
  world_map: {
    icon: Globe,
    titleFr: 'Carte mondiale & quartiers en veille',
    titleEn: 'World map & districts on standby',
    descFr: 'Visualisez les pays, villes et quartiers réels d’où provient votre audience.',
    descEn: 'Explore real countries, cities, and districts sending traffic to your site.',
    hintFr: 'Aucun point géographique mesuré',
    hintEn: 'No geographic signal yet',
  },
  audience: {
    icon: Users,
    titleFr: 'Audience & cohortes en veille',
    titleEn: 'Audience & cohorts on standby',
    descFr: 'Suivez vos visiteurs nouveaux, récurrents et leur fidélité semaine après semaine.',
    descEn: 'Track new vs returning visitors and retention week after week.',
    hintFr: 'Courbes prêtes à se tracer',
    hintEn: 'Curves ready to draw',
  },
  acquisition: {
    icon: BarChart3,
    titleFr: 'Acquisition & UTM en veille',
    titleEn: 'Acquisition & UTM on standby',
    descFr: 'Découvrez exactement quels canaux (SEO, réseaux, direct, campagnes) génèrent du trafic.',
    descEn: 'See which channels (SEO, social, direct, campaigns) bring traffic.',
    hintFr: 'Canaux en attente d’attribution',
    hintEn: 'Channels awaiting attribution',
  },
  behavior: {
    icon: GitBranch,
    titleFr: 'Parcours & pages en veille',
    titleEn: 'Behavior & journeys on standby',
    descFr: 'Comprenez comment vos visiteurs naviguent d’une page à l’autre jusqu’à la sortie.',
    descEn: 'Understand how visitors move from entry page to conversion or exit.',
    hintFr: 'Trajectoires prêtes à enregistrer',
    hintEn: 'Paths ready to record',
  },
  conversions: {
    icon: Filter,
    titleFr: 'Funnels & E-commerce en veille',
    titleEn: 'Funnels & E-com on standby',
    descFr: 'Mesurez vos conversions, paniers et revenus estimés dans votre devise locale.',
    descEn: 'Measure conversions, checkouts, and estimated revenue in your local currency.',
    hintFr: 'Entonnoir prêt à capter',
    hintEn: 'Funnel ready to capture',
  },
  intelligence: {
    icon: Bot,
    titleFr: 'Anti-fraude & IA en veille',
    titleEn: 'Anti-fraud & AI on standby',
    descFr: 'Distinguez automatiquement les vrais humains, les robots utiles et les crawlers IA.',
    descEn: 'Automatically separate real humans, helpful bots, and AI crawlers.',
    hintFr: 'Bouclier de trafic armé',
    hintEn: 'Traffic shield armed',
  },
  privacy_ga4: {
    icon: ShieldCheck,
    titleFr: 'Confidentialité & GA4',
    titleEn: 'Privacy & GA4',
    descFr: 'Mesure sans cookie tiers prête dès que votre premier site est relié.',
    descEn: 'Cookieless measurement ready as soon as your first site is connected.',
    hintFr: 'Prêt pour activation',
    hintEn: 'Ready to activate',
  },
};

function normalizeQuickUrl(raw: string): { siteUrl: string; siteName: string } | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
  try {
    const parsed = new URL(withProto);
    if (!parsed.hostname || !parsed.hostname.includes('.')) return null;
    const base = parsed.hostname.replace(/^www\./i, '').split('.')[0] || 'Mon site';
    const prettyName = base.charAt(0).toUpperCase() + base.slice(1).replace(/[-_]+/g, ' ');
    return {
      siteUrl: `${parsed.protocol}//${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`,
      siteName: prettyName,
    };
  } catch {
    return null;
  }
}

function TabSilhouette({ section }: { section: AnalyticsEmptyTabId }) {
  if (section === 'world_map') {
    return (
      <div className="relative w-36 h-24 mx-auto flex items-center justify-center opacity-70" aria-hidden="true">
        <div className="w-24 h-24 rounded-full border border-dashed border-teal-500/40 relative flex items-center justify-center">
          <div className="w-16 h-16 rounded-full border border-teal-500/25" />
          <span className="absolute top-3 left-6 w-2 h-2 rounded-full bg-teal-400/50 animate-pulse" />
          <span className="absolute bottom-5 right-5 w-1.5 h-1.5 rounded-full bg-indigo-400/50 animate-pulse" />
          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full bg-teal-500/60" />
          <div className="absolute inset-x-0 top-1/2 h-px bg-teal-500/20" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-teal-500/20" />
        </div>
      </div>
    );
  }
  if (section === 'acquisition') {
    return (
      <div className="flex items-end justify-center gap-2.5 h-20 opacity-70" aria-hidden="true">
        {[28, 48, 36, 62, 42].map((h, i) => (
          <div
            key={i}
            className="w-7 rounded-t-lg border border-dashed border-teal-500/35 bg-teal-500/5"
            style={{ height: `${h}px` }}
          />
        ))}
      </div>
    );
  }
  if (section === 'behavior') {
    return (
      <div className="flex items-center justify-center gap-2 h-20 opacity-75" aria-hidden="true">
        {['Entrée', 'Page', 'Action'].map((label, i) => (
          <React.Fragment key={label}>
            <div className="px-3 py-2 rounded-xl border border-dashed border-teal-500/40 bg-teal-500/5 text-[10px] font-mono text-teal-700/70 dark:text-teal-300/70">
              {label}
            </div>
            {i < 2 && <ArrowRight className="w-3.5 h-3.5 text-teal-500/40 shrink-0" />}
          </React.Fragment>
        ))}
      </div>
    );
  }
  if (section === 'conversions') {
    return (
      <div className="flex flex-col items-center gap-1.5 py-2 opacity-75" aria-hidden="true">
        {['w-40', 'w-28', 'w-16'].map((w, i) => (
          <div
            key={w}
            className={`${w} h-4 rounded-md border border-dashed border-teal-500/40 bg-teal-500/${i === 0 ? '10' : '5'}`}
          />
        ))}
      </div>
    );
  }
  if (section === 'intelligence') {
    return (
      <div className="relative w-20 h-20 mx-auto flex items-center justify-center" aria-hidden="true">
        <div className="absolute inset-0 rounded-full border border-teal-500/20 animate-ping" style={{ animationDuration: '3s' }} />
        <div className="w-16 h-16 rounded-full border border-dashed border-teal-500/40 flex items-center justify-center bg-teal-500/5">
          <Bot className="w-7 h-7 text-teal-600/70 dark:text-teal-400/70" />
        </div>
      </div>
    );
  }
  if (section === 'audience') {
    return (
      <svg viewBox="0 0 220 70" className="w-48 h-16 mx-auto opacity-70" aria-hidden="true">
        <path
          d="M 8 56 Q 55 48, 92 42 T 165 34 T 212 22"
          fill="none"
          stroke="currentColor"
          className="text-teal-500/45"
          strokeWidth="2"
          strokeDasharray="5 5"
        />
        <line x1="8" y1="60" x2="212" y2="60" stroke="currentColor" className="text-slate-300 dark:text-slate-700" strokeWidth="1" />
      </svg>
    );
  }
  // Default realtime radar
  return (
    <div className="relative w-24 h-24 mx-auto flex items-center justify-center" aria-hidden="true">
      <div
        className="absolute inset-0 rounded-full border border-teal-500/25 animate-ping"
        style={{ animationDuration: '3.2s' }}
      />
      <div className="w-16 h-16 rounded-full border border-dashed border-teal-500/40 flex items-center justify-center">
        <div className="w-9 h-9 rounded-full bg-teal-500/10 border border-teal-500/35 flex items-center justify-center">
          <Radio className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        </div>
      </div>
    </div>
  );
}

export const AnalyticsEmptyState: React.FC<AnalyticsEmptyStateProps> = ({
  lang,
  section,
  site,
  onSiteCreated,
  onOpenScriptModal,
  onSwitchToPrivacy,
}) => {
  const copilot = useCopilot();
  const { countryCode } = useLocale();
  const [urlInput, setUrlInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const meta = TAB_META[section];
  const Icon = meta.icon;
  const hasSite = Boolean(site);

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');
    const parsed = normalizeQuickUrl(urlInput);
    if (!parsed) {
      setError(
        lang === 'fr'
          ? 'Veuillez saisir un lien ou domaine valide (ex. monsite.com).'
          : 'Please enter a valid URL or domain (e.g. mysite.com).'
      );
      return;
    }
    setSubmitting(true);
    try {
      await api.createSite({
        siteName: parsed.siteName,
        siteUrl: parsed.siteUrl,
        assetKind: 'website',
        countryCode: countryCode || 'BJ',
      });
      setUrlInput('');
      setSuccessMsg(
        lang === 'fr'
          ? `${parsed.siteName} ajouté avec succès ! Installez maintenant votre balise pour activer les mesures.`
          : `${parsed.siteName} added! Now install your tracking tag to start live measurement.`
      );
      onSiteCreated();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : lang === 'fr'
            ? 'Impossible d’ajouter ce site pour le moment.'
            : 'Unable to add this site right now.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const openInCopilot = () => {
    copilot.setDockOpen(true);
  };

  const steps = [
    {
      num: 1,
      done: hasSite,
      label: lang === 'fr' ? 'Ajouter un site ou un lien' : 'Add a site or URL',
    },
    {
      num: 2,
      done: false,
      label: lang === 'fr' ? 'Installer & valider la balise' : 'Install & verify tag',
    },
    {
      num: 3,
      done: false,
      label: lang === 'fr' ? 'Premier signal mesuré' : 'First signal measured',
    },
  ];

  return (
    <section className="rounded-2xl border border-dashed border-teal-500/35 bg-gradient-to-b from-teal-500/[0.04] via-white to-slate-50/60 dark:from-teal-500/[0.06] dark:via-[#0D1320] dark:to-[#090D16] p-6 sm:p-8 text-center space-y-6">
      {/* Silhouette radar / tab visual */}
      <div className="space-y-3">
        <TabSilhouette section={section} />
        <div className="inline-flex items-center gap-1.5 text-[11px] font-mono text-teal-700 dark:text-teal-400">
          <Icon className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? meta.hintFr : meta.hintEn}</span>
        </div>
      </div>

      {/* Primary honest empty message */}
      <div className="max-w-xl mx-auto space-y-2">
        <h2 className="font-display text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
          {hasSite
            ? lang === 'fr'
              ? `En attente du premier signal pour ${site!.siteName}`
              : `Waiting for the first signal from ${site!.siteName}`
            : lang === 'fr'
              ? 'Aucune donnée disponible pour le moment'
              : 'No data available yet'}
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {hasSite
            ? lang === 'fr'
              ? 'Votre site est enregistré, mais la balise de suivi n’a pas encore envoyé d’événement réel. Installez-la pour allumer cet onglet.'
              : 'Your site is registered, but the tracking tag has not sent any live event yet. Install it to unlock this tab.'
            : lang === 'fr'
              ? 'Veuillez ajouter un site ou coller un lien ci-dessous pour activer Genuis Analytics et débloquer cet onglet.'
              : 'Please add a site or paste a URL below to activate Genuis Analytics and unlock this tab.'}
        </p>
        <p className="text-[11px] text-slate-500 dark:text-slate-400">
          <strong className="font-medium text-slate-700 dark:text-slate-200">
            {lang === 'fr' ? meta.titleFr : meta.titleEn} :
          </strong>{' '}
          {lang === 'fr' ? meta.descFr : meta.descEn}
        </p>
      </div>

      {/* Action Area: State A (quick inline add URL) OR State B (install tracking script) */}
      {!hasSite ? (
        <div className="max-w-lg mx-auto space-y-3">
          <form onSubmit={handleQuickAdd} className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1 min-w-0">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder={lang === 'fr' ? 'https://votre-site.com' : 'https://your-site.com'}
                className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500"
              />
            </div>
            <button
              type="submit"
              disabled={submitting || !urlInput.trim()}
              className="h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 shrink-0 transition-colors"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
              <span>{lang === 'fr' ? 'Ajouter ce site' : 'Add this site'}</span>
            </button>
          </form>

          {error && <p className="text-xs text-rose-600 dark:text-rose-400">{error}</p>}
          {successMsg && <p className="text-xs text-emerald-600 dark:text-emerald-400">{successMsg}</p>}

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={openInCopilot}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500 text-xs font-medium transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-teal-500" />
              <span>{lang === 'fr' ? 'Lancer via Genuis Copilot' : 'Launch via Genuis Copilot'}</span>
            </button>
            {copilot.permissions.visualGuideEnabled !== false && (
              <button
                type="button"
                onClick={() => copilot.startGuide('add_site', 'overview')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-500/30 bg-indigo-50/70 dark:bg-indigo-950/25 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950/40 text-xs font-medium transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
                <span>{lang === 'fr' ? 'Me guider à l’écran →' : 'Guide me on screen →'}</span>
              </button>
            )}
            {onSwitchToPrivacy && (
              <button
                type="button"
                onClick={onSwitchToPrivacy}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white underline"
              >
                <span>{lang === 'fr' ? 'Ou relier GA4' : 'Or connect GA4'}</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-center gap-2.5">
          {onOpenScriptModal && (
            <button
              type="button"
              onClick={onOpenScriptModal}
              className="h-11 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Radio className="w-4 h-4" />
              <span>{lang === 'fr' ? 'Installer & valider la balise' : 'Install & verify tag'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={openInCopilot}
            className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-teal-500 text-xs sm:text-sm font-medium inline-flex items-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-4 h-4 text-teal-500" />
            <span>{lang === 'fr' ? 'Aide Genuis Copilot' : 'Genuis Copilot help'}</span>
          </button>
        </div>
      )}

      {/* 3-Step Unlock Progress */}
      <div className="max-w-xl mx-auto pt-4 border-t border-slate-200/70 dark:border-slate-800/80">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-left sm:text-center">
          {steps.map((st) => (
            <div
              key={st.num}
              className={`flex sm:flex-col items-center gap-2 px-3 py-2 rounded-xl border text-[11px] ${
                st.done
                  ? 'border-emerald-500/35 bg-emerald-500/5 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200/80 dark:border-slate-800 bg-white/70 dark:bg-slate-900/50 text-slate-500 dark:text-slate-400'
              }`}
            >
              {st.done ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
              ) : (
                <span className="w-4 h-4 rounded-full border border-slate-300 dark:border-slate-600 inline-flex items-center justify-center font-mono text-[10px] shrink-0">
                  {st.num}
                </span>
              )}
              <span className="font-medium leading-tight">{st.label}</span>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-3">
          {lang === 'fr'
            ? 'Zéro chiffre fictif · 100 % de vos courbes démarrent sur des signaux réels.'
            : 'Zero fake numbers · 100% of charts start from real measured signals.'}
        </p>
      </div>
    </section>
  );
};
