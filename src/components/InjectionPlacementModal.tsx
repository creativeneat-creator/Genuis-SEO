import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Image as ImageIcon,
  Layers,
  Link2,
  Lock,
  Radio,
  ShieldCheck,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import type { InjectionPlacement, Lang } from '../../shared/types';

export interface PlacementMeta {
  id: InjectionPlacement;
  labelFr: string;
  labelEn: string;
  speedFr: string;
  speedEn: string;
  risk: 'low' | 'medium';
  whereFr: string;
  whereEn: string;
  whyBotsFr: string;
  whyBotsEn: string;
  guardrailFr: string;
  guardrailEn: string;
  icon: React.FC<{ className?: string }>;
}

export const INJECTION_PLACEMENTS: PlacementMeta[] = [
  {
    id: 'above_the_fold',
    labelFr: 'Haut de page (au-dessus de la ligne de flottaison)',
    labelEn: 'Above the fold (intro block)',
    speedFr: 'Très rapide (quelques heures à 2 jours)',
    speedEn: 'Very fast (hours to 2 days)',
    risk: 'medium',
    whereFr: 'Sous le H1 principal, dans les 150 premiers mots visibles sans scroller.',
    whereEn: 'Directly under the main H1, inside the first 150 visible words.',
    whyBotsFr: 'Googlebot, Bingbot et GPTBot pondèrent fortement le premier bloc HTML lu lors du crawl mobile-first.',
    whyBotsEn: 'Googlebot, Bingbot, and GPTBot weight the first HTML content block heavily during mobile-first crawling.',
    guardrailFr: 'Limitez à 2–3 phrases naturelles pour ne pas dégrader le CTR ni la conversion.',
    guardrailEn: 'Keep to 2–3 natural sentences to preserve readability and conversion.',
    icon: Sparkles,
  },
  {
    id: 'h2_section',
    labelFr: 'Section H2 éditoriale structurée',
    labelEn: 'Structured editorial H2 section',
    speedFr: 'Rapide (1 à 4 jours)',
    speedEn: 'Fast (1 to 4 days)',
    risk: 'low',
    whereFr: 'Dans le corps principal de la page, juste après les arguments clés ou le comparatif.',
    whereEn: 'Inside the main article/page body, right after core value propositions.',
    whyBotsFr: 'Structure claire en entités (H2 + paragraphe dense) idéale pour les Featured Snippets et les résumés IA.',
    whyBotsEn: 'Clear entity hierarchy (H2 + concise paragraph) ideal for Featured Snippets and AI Overviews.',
    guardrailFr: 'Max 1 nouvelle section H2 similaire par page / mois pour éviter la sur-optimisation.',
    guardrailEn: 'Limit to 1 similar H2 block per page per month to prevent over-optimization.',
    icon: Layers,
  },
  {
    id: 'faq_schema',
    labelFr: 'Bloc FAQ visible + JSON-LD Schema.org',
    labelEn: 'Visible FAQ block + FAQPage JSON-LD',
    speedFr: 'Très rapide (1 à 3 jours)',
    speedEn: 'Very fast (1 to 3 days)',
    risk: 'low',
    whereFr: 'En bas de contenu visible + balise <script type="application/ld+json"> synchronisée dans le <head>/footer.',
    whereEn: 'At bottom of visible content + matching <script type="application/ld+json"> tag.',
    whyBotsFr: 'Permet aux moteurs classiques et aux moteurs IA (Perplexity, ChatGPT) d’extraire une réponse directe vérifiable.',
    whyBotsEn: 'Helps search engines and AI answer engines extract verified question-answer pairs directly.',
    guardrailFr: 'La question/réponse doit être identique dans le HTML visible et dans le JSON-LD.',
    guardrailEn: 'Visible FAQ copy must match the JSON-LD text verbatim.',
    icon: Code2,
  },
  {
    id: 'internal_link',
    labelFr: 'Maillage interne (ancre contextuelle)',
    labelEn: 'Internal link (contextual anchor)',
    speedFr: 'Rapide (1 à 5 jours)',
    speedEn: 'Fast (1 to 5 days)',
    risk: 'low',
    whereFr: 'Depuis une page déjà bien classée ou la page d’accueil vers l’URL cible stratégique.',
    whereEn: 'From an authoritative or homepage page pointing to the target URL.',
    whyBotsFr: 'Les robots suivent les liens internes prioritaires en continu et transfèrent l’autorité (PageRank interne).',
    whyBotsEn: 'Crawlers continuously follow high-authority internal links and pass link equity.',
    guardrailFr: 'Variez les ancres (évitez plus de 2 ancres exactes identiques sur le même site).',
    guardrailEn: 'Vary anchor texts (avoid repeating the exact match anchor excessively).',
    icon: Link2,
  },
  {
    id: 'image_alt',
    labelFr: 'Attributs ALT & légendes médias',
    labelEn: 'Image ALT attributes & captions',
    speedFr: 'Moyen (3 à 10 jours)',
    speedEn: 'Medium (3 to 10 days)',
    risk: 'low',
    whereFr: 'Sur 1 à 2 images contextuelles de la page cible (attribut alt descriptif + légende).',
    whereEn: 'On 1–2 relevant images inside the target page (descriptive alt + caption).',
    whyBotsFr: 'Renforce la sémantique visuelle, Google Images et la conformité accessibilité WCAG sans toucher au texte.',
    whyBotsEn: 'Boosts Google Images visibility, semantic context, and WCAG accessibility safely.',
    guardrailFr: 'Décrivez réellement l’image ; pas de bourrage de mots-clés.',
    guardrailEn: 'Describe what the image actually depicts; avoid keyword stuffing.',
    icon: ImageIcon,
  },
  {
    id: 'sitemap_indexnow',
    labelFr: 'Signal Sitemap + Ping IndexNow',
    labelEn: 'Sitemap lastmod + IndexNow ping',
    speedFr: 'Instantané à 24h (Bing/Yandex)',
    speedEn: 'Instant to 24h (Bing/Yandex)',
    risk: 'low',
    whereFr: 'Mise à jour de <lastmod> dans sitemap.xml et notification directe IndexNow / plugin WordPress.',
    whereEn: 'Update <lastmod> in sitemap.xml and push IndexNow notification via WordPress plugin.',
    whyBotsFr: 'Alerte directement Bingbot, YandexBot et Seznam de la modification sans attendre le prochain cycle de crawl.',
    whyBotsEn: 'Directly notifies Bingbot, YandexBot, and partners without waiting for passive recrawl.',
    guardrailFr: 'À combiner avec un vrai changement de contenu visible (jamais de faux lastmod).',
    guardrailEn: 'Always pair with a real visible content update (never fake lastmod dates).',
    icon: Radio,
  },
];

export function getPlacementMeta(id?: InjectionPlacement): PlacementMeta {
  return INJECTION_PLACEMENTS.find((p) => p.id === id) || INJECTION_PLACEMENTS[1];
}

interface InjectionPlacementModalProps {
  open: boolean;
  lang: Lang;
  query: string;
  targetUrl: string;
  initialH2: string;
  initialParagraph: string;
  initialFaqQuestion: string;
  initialFaqAnswer: string;
  recommendedPlacement?: InjectionPlacement;
  originCommentSnippet?: string;
  manualEnabled: boolean;
  autoEnabled: boolean;
  busy: boolean;
  onClose: () => void;
  onApply: (payload: {
    mode: 'manual' | 'auto_safe';
    placement: InjectionPlacement;
    targetUrl: string;
    h2: string;
    paragraph: string;
    faqQuestion: string;
    faqAnswer: string;
  }) => void;
}

export const InjectionPlacementModal: React.FC<InjectionPlacementModalProps> = ({
  open,
  lang,
  query,
  targetUrl: initUrl,
  initialH2,
  initialParagraph,
  initialFaqQuestion,
  initialFaqAnswer,
  recommendedPlacement,
  originCommentSnippet,
  manualEnabled,
  autoEnabled,
  busy,
  onClose,
  onApply,
}) => {
  const [placement, setPlacement] = useState<InjectionPlacement>(recommendedPlacement || 'h2_section');
  const [targetUrl, setTargetUrl] = useState(initUrl);
  const [h2, setH2] = useState(initialH2);
  const [paragraph, setParagraph] = useState(initialParagraph);
  const [faqQuestion, setFaqQuestion] = useState(initialFaqQuestion);
  const [faqAnswer, setFaqAnswer] = useState(initialFaqAnswer);

  useEffect(() => {
    if (open) {
      setPlacement(recommendedPlacement || 'h2_section');
      setTargetUrl(initUrl);
      setH2(initialH2);
      setParagraph(initialParagraph);
      setFaqQuestion(initialFaqQuestion);
      setFaqAnswer(initialFaqAnswer);
    }
  }, [open, recommendedPlacement, initUrl, initialH2, initialParagraph, initialFaqQuestion, initialFaqAnswer]);

  if (!open) return null;

  const selectedMeta = getPlacementMeta(placement);
  const previewJsonLd = JSON.stringify(
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: faqQuestion,
          acceptedAnswer: { '@type': 'Answer', text: faqAnswer },
        },
      ],
    },
    null,
    2
  );

  const submit = (mode: 'manual' | 'auto_safe') => {
    onApply({ mode, placement, targetUrl: targetUrl.trim() || '/', h2: h2.trim(), paragraph: paragraph.trim(), faqQuestion: faqQuestion.trim(), faqAnswer: faqAnswer.trim() });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-5 sm:p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-600 dark:text-teal-400">
              {lang === 'fr'
                ? 'Emplacement guidé d’injection (optimisé pour les robots)'
                : 'Guided Injection Placement (crawler-discovery optimized)'}
            </p>
            <h3 className="text-lg sm:text-xl font-semibold text-slate-900 dark:text-white mt-0.5 truncate">
              {query}
            </h3>
            {originCommentSnippet && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 italic">
                {lang === 'fr' ? 'Signal social source : ' : 'Source social signal: '}
                {originCommentSnippet}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 1. Choose Placement */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'fr'
                ? '1. Où injecter pour que les robots trouvent et classent vite ?'
                : '1. Where to inject for fastest crawler discovery?'}
            </h4>
            {recommendedPlacement && (
              <span className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                {lang === 'fr' ? 'Zone recommandée pré-sélectionnée' : 'Recommended zone pre-selected'}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {INJECTION_PLACEMENTS.map((p) => {
              const Icon = p.icon;
              const active = placement === p.id;
              const isRec = recommendedPlacement === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlacement(p.id)}
                  className={`text-left rounded-xl border p-3 transition-colors space-y-1.5 ${
                    active
                      ? 'border-teal-500 bg-teal-50 dark:bg-teal-500/10'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`} />
                    <span
                      className={`text-[10px] font-mono ${
                        p.risk === 'low' ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {p.risk === 'low' ? (lang === 'fr' ? 'risque faible' : 'low risk') : (lang === 'fr' ? 'prudent' : 'moderate')}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {lang === 'fr' ? p.labelFr : p.labelEn}
                  </p>
                  <p className="text-[11px] text-teal-700 dark:text-teal-300 font-medium">
                    {lang === 'fr' ? p.speedFr : p.speedEn}
                    {isRec ? ` · ${lang === 'fr' ? 'Recommandé' : 'Best'}` : ''}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-teal-500/25 bg-teal-500/5 p-3.5 text-xs space-y-1.5">
            <p className="text-slate-800 dark:text-slate-100">
              <strong>{lang === 'fr' ? 'Emplacement exact : ' : 'Exact slot: '}</strong>
              {lang === 'fr' ? selectedMeta.whereFr : selectedMeta.whereEn}
            </p>
            <p className="text-slate-600 dark:text-slate-300">
              <strong>{lang === 'fr' ? 'Pourquoi les robots le voient vite : ' : 'Why crawlers pick it up fast: '}</strong>
              {lang === 'fr' ? selectedMeta.whyBotsFr : selectedMeta.whyBotsEn}
            </p>
            <p className="text-amber-700 dark:text-amber-300 flex items-start gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                <strong>{lang === 'fr' ? 'Garde-fou anti sur-optimisation : ' : 'Safety guardrail: '}</strong>
                {lang === 'fr' ? selectedMeta.guardrailFr : selectedMeta.guardrailEn}
              </span>
            </p>
          </div>
        </div>

        {/* 2. Editable Content */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
          <div className="space-y-3">
            <h4 className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? '2. Ajuster le contenu à injecter' : '2. Edit payload to inject'}
            </h4>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {lang === 'fr' ? 'URL cible' : 'Target URL'}
              </label>
              <input
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 font-mono text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {lang === 'fr' ? 'Titre H2 / Intertitre' : 'H2 Heading'}
              </label>
              <input
                value={h2}
                onChange={(e) => setH2(e.target.value)}
                className="w-full min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">
                {lang === 'fr' ? 'Paragraphe / réponse directe' : 'Paragraph / direct answer'}
              </label>
              <textarea
                rows={3}
                value={paragraph}
                onChange={(e) => setParagraph(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div className="grid grid-cols-1 gap-2">
              <input
                value={faqQuestion}
                onChange={(e) => setFaqQuestion(e.target.value)}
                placeholder={lang === 'fr' ? 'Question FAQ JSON-LD' : 'FAQ JSON-LD Question'}
                className="w-full min-h-[36px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 text-xs text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={faqAnswer}
                onChange={(e) => setFaqAnswer(e.target.value)}
                placeholder={lang === 'fr' ? 'Réponse FAQ JSON-LD' : 'FAQ JSON-LD Answer'}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2.5 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {/* 3. Live Before / After Diff Preview */}
          <div className="space-y-3">
            <h4 className="font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {lang === 'fr' ? '3. Aperçu Avant / Après & JSON-LD' : '3. Before / After Diff & JSON-LD'}
            </h4>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 p-3 space-y-1">
              <p className="font-semibold text-slate-500">{lang === 'fr' ? 'AVANT (page actuelle)' : 'BEFORE (current page)'}</p>
              <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                {lang === 'fr'
                  ? `Emplacement « ${selectedMeta.labelFr} » dépourvu de réponse dédiée à « ${query} ». Snapshot complet archivé par Rollback Guard.`
                  : `Slot "${selectedMeta.labelEn}" lacks dedicated answer for "${query}". Full snapshot stored by Rollback Guard.`}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-500/5 p-3 space-y-1.5">
              <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                {lang === 'fr' ? `APRÈS (${selectedMeta.labelFr})` : `AFTER (${selectedMeta.labelEn})`}
              </p>
              <p className="font-semibold text-slate-900 dark:text-white">&lt;h2&gt;{h2 || '—'}&lt;/h2&gt;</p>
              <p className="text-slate-700 dark:text-slate-200 leading-relaxed">{paragraph || '—'}</p>
            </div>
            <pre className="rounded-xl bg-slate-950 text-teal-300 p-3 text-[11px] font-mono overflow-x-auto max-h-40">
              {previewJsonLd}
            </pre>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4">
          <p className="text-[11px] text-slate-500">
            {lang === 'fr'
              ? 'Restauration 1 clic garantie via Rollback Guard + synchronisation hook WordPress.'
              : 'Guaranteed 1-click Rollback Guard + WordPress plugin hook sync.'}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {lang === 'fr' ? 'Annuler' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={!manualEnabled || busy || !h2.trim()}
              onClick={() => submit('manual')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium disabled:opacity-50"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>{busy ? '…' : lang === 'fr' ? 'Appliquer (Manuel 1 clic)' : 'Apply (Manual 1-click)'}</span>
            </button>
            <button
              type="button"
              disabled={!autoEnabled || busy || !h2.trim()}
              onClick={() => submit('auto_safe')}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl border border-teal-500/40 bg-teal-500/10 text-teal-700 dark:text-teal-300 text-xs font-medium disabled:opacity-50"
            >
              {autoEnabled ? <Zap className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              <span>{lang === 'fr' ? 'Auto-Injection Sécurisée' : 'Safe Auto-Inject'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
