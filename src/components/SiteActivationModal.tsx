import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  KeyRound,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { Lang, SiteRecord } from '../../shared/types';
import { api } from '../lib/api';

interface SiteActivationModalProps {
  open: boolean;
  lang: Lang;
  site?: SiteRecord;
  appUrl: string;
  onClose: () => void;
  onVerified: (updatedSite: SiteRecord) => void;
}

type InstallTab = 'html' | 'wordpress' | 'shopify' | 'gtm';

export const isSiteTrackingAuthorized = (site?: SiteRecord): boolean => {
  if (!site) return false;
  if (site.sourceProduct === 'whatsads' || site.sourceProduct === 'geniis') return true;
  return site.trackingStatus === 'tracking_active';
};

export const SiteActivationModal: React.FC<SiteActivationModalProps> = ({
  open,
  lang,
  site,
  appUrl,
  onClose,
  onVerified,
}) => {
  const [tab, setTab] = useState<InstallTab>('html');
  const [copied, setCopied] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; title: string; detail: string } | null>(null);

  const baseUrl = useMemo(() => (appUrl || window.location.origin).replace(/\/$/, ''), [appUrl]);
  const snippet = useMemo(() => {
    if (!site) return '';
    return `<script async defer src="${baseUrl}/t.js?key=${encodeURIComponent(site.genuisSiteKey)}" data-genius-key="${site.genuisSiteKey}"></script>`;
  }, [baseUrl, site]);

  if (!open || !site) return null;

  const isBridge = site.sourceProduct === 'whatsads' || site.sourceProduct === 'geniis';
  const alreadyAuthorized = isSiteTrackingAuthorized(site);

  const handleCopy = async (text: string, isKey = false) => {
    try {
      await navigator.clipboard.writeText(text);
      if (isKey) {
        setCopiedKey(true);
        setTimeout(() => setCopiedKey(false), 1800);
      } else {
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      // Clipboard fallback ignored
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    setFeedback(null);
    try {
      const res = await api.verifySiteTracking(site.id);
      if (res.verified && res.site) {
        setFeedback({
          kind: 'ok',
          title: lang === 'fr' ? 'Site vérifié et autorisé !' : 'Site verified and authorized!',
          detail:
            res.message ||
            (lang === 'fr'
              ? 'Vos statistiques en direct sont désormais actives dans Genuis Analytics et Search Control.'
              : 'Your live metrics are now active in Genuis Analytics and Search Control.'),
        });
        onVerified(res.site);
      } else {
        setFeedback({
          kind: 'err',
          title: lang === 'fr' ? 'Script pas encore détecté' : 'Script not detected yet',
          detail:
            res.details ||
            (lang === 'fr'
              ? 'Collez le script unique juste avant la balise </head> de votre site, videz votre cache si besoin, puis réessayez.'
              : 'Paste the unique script right before the closing </head> tag of your site, clear your cache if needed, and retry.'),
        });
      }
    } catch {
      setFeedback({
        kind: 'err',
        title: lang === 'fr' ? 'Vérification impossible' : 'Verification failed',
        detail:
          lang === 'fr'
            ? 'Vérifiez votre connexion et assurez-vous que la page d’accueil du site est accessible.'
            : 'Check your connection and make sure your homepage is publicly reachable.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const tabs: Array<{ id: InstallTab; label: string }> = [
    { id: 'html', label: lang === 'fr' ? 'Code HTML' : 'HTML Code' },
    { id: 'wordpress', label: 'WordPress V1.0' },
    { id: 'shopify', label: 'Shopify' },
    { id: 'gtm', label: lang === 'fr' ? 'Autre plateforme' : 'Other CMS' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="site-activation-title"
    >
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-slate-100 dark:border-slate-800">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-600 dark:text-teal-400">
              {alreadyAuthorized ? <ShieldCheck className="w-4 h-4" /> : <KeyRound className="w-4 h-4" />}
              <span>
                {alreadyAuthorized
                  ? lang === 'fr'
                    ? 'Site autorisé · Mesure active'
                    : 'Site authorized · Active tracking'
                  : lang === 'fr'
                    ? 'Activation requise avant l’affichage des données'
                    : 'Activation required before metrics unlock'}
              </span>
            </div>
            <h2 id="site-activation-title" className="text-lg font-bold text-slate-950 dark:text-white">
              {lang === 'fr' ? `Installer le script unique — ${site.siteName}` : `Install unique script — ${site.siteName}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono truncate">{site.siteUrl}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {isBridge ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800/60 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-1">
                <p className="font-semibold">
                  {lang === 'fr'
                    ? `Site connecté automatiquement depuis ${site.sourceProduct === 'whatsads' ? 'WhatsAds' : 'Geniis'}`
                    : `Automatically connected from ${site.sourceProduct === 'whatsads' ? 'WhatsAds' : 'Geniis'}`}
                </p>
                <p>
                  {lang === 'fr'
                    ? 'Aucune installation manuelle n’est nécessaire : vos statistiques en direct et votre suivi Search Control sont déjà autorisés.'
                    : 'No manual script setup is required: your live metrics and Search Control tracking are already authorized.'}
                </p>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50 dark:bg-amber-950/25 p-4 flex items-start gap-3">
              <Lock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
                <p className="font-semibold">
                  {lang === 'fr'
                    ? 'Un seul script léger et strictement unique à ce site'
                    : 'One lightweight script strictly unique to this site'}
                </p>
                <p>
                  {lang === 'fr'
                    ? 'Cette clé est générée exclusivement pour ce domaine et alimente à la fois Genuis Analytics et Genuis Search Control (visiteurs en direct, sources, pages 404, vitesse réelle). Les statistiques restent verrouillées jusqu’à validation.'
                    : 'This key is generated exclusively for this domain and feeds both Genuis Analytics and Genuis Search Control (live visitors, sources, 404s, real speed). Metrics remain locked until verified.'}
                </p>
              </div>
            </div>
          )}

          {/* Unique Key Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 p-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider font-medium text-slate-500 dark:text-slate-400">
                {lang === 'fr' ? 'Clé unique de votre site' : 'Unique site key'}
              </p>
              <p className="font-mono text-sm font-semibold text-slate-950 dark:text-white mt-0.5">{site.genuisSiteKey}</p>
            </div>
            <button
              type="button"
              onClick={() => handleCopy(site.genuisSiteKey, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-teal-500"
            >
              {copiedKey ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedKey ? (lang === 'fr' ? 'Copiée' : 'Copied') : lang === 'fr' ? 'Copier la clé' : 'Copy key'}</span>
            </button>
          </div>

          {/* Code snippet box */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
                <Code2 className="w-4 h-4 text-teal-600" />
                {lang === 'fr' ? 'Votre script unique (1 seule ligne)' : 'Your unique 1-line script'}
              </span>
              <button
                type="button"
                onClick={() => handleCopy(snippet)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-medium transition-colors"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? (lang === 'fr' ? 'Script copié !' : 'Copied!') : lang === 'fr' ? 'Copier le script' : 'Copy script'}</span>
              </button>
            </div>
            <pre className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 text-teal-300 p-4 text-[11px] sm:text-xs font-mono overflow-x-auto whitespace-pre-wrap break-all leading-relaxed">
              {snippet}
            </pre>
          </div>

          {/* Installation tabs */}
          <div className="space-y-3">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 w-fit max-w-full overflow-x-auto">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                    tab === t.id
                      ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 leading-relaxed">
              {tab === 'html' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Installation en 30 secondes (site HTML / sur-mesure) :' : '30-second setup (HTML / custom site):'}
                  </p>
                  <p>1. {lang === 'fr' ? 'Ouvrez le modèle principal de votre site (header ou index.html).' : 'Open your site main template (header or index.html).'}</p>
                  <p>2. {lang === 'fr' ? 'Collez la ligne ci-dessus juste avant la balise </head>.' : 'Paste the line above just before the closing </head> tag.'}</p>
                  <p>3. {lang === 'fr' ? 'Publiez votre site puis cliquez sur « Vérifier & autoriser mon site ».' : 'Publish your site and click "Verify & authorize my site".'}</p>
                </>
              )}
              {tab === 'wordpress' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Installation rapide via WordPress Rank Math Pro+ :' : 'Fast setup via WordPress Rank Math Pro+:'}
                  </p>
                  <p>1. {lang === 'fr' ? 'Activez le plugin Genuis SEO Connector dans votre tableau de bord WordPress.' : 'Activate the Genuis SEO Connector plugin in your WordPress dashboard.'}</p>
                  <p>2. {lang === 'fr' ? 'Collez votre clé de site (et votre Key ID / secret HMAC généré dans Intégrations → WordPress pour activer audits et injection).' : 'Paste your site key (and optional Key ID / HMAC secret generated in Integrations → WordPress for audits & injection).'}</p>
                  <p>3. {lang === 'fr' ? 'Cliquez sur « Tester la connexion HMAC » puis enregistrez : le script et la protection s’activent aussitôt.' : 'Click "Test HMAC connection" and save: the script and protection activate immediately.'}</p>
                </>
              )}
              {tab === 'shopify' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Installation sur Shopify :' : 'Setup on Shopify:'}
                  </p>
                  <p>1. {lang === 'fr' ? 'Allez dans Boutique en ligne → Thèmes → Modifier le code.' : 'Go to Online Store → Themes → Edit code.'}</p>
                  <p>2. {lang === 'fr' ? 'Ouvrez layout/theme.liquid et collez le script juste avant </head>.' : 'Open layout/theme.liquid and paste the script just before </head>.'}</p>
                  <p>3. {lang === 'fr' ? 'Enregistrez puis cliquez sur le bouton de vérification ci-dessous.' : 'Save and click the verification button below.'}</p>
                </>
              )}
              {tab === 'gtm' && (
                <>
                  <p className="font-semibold text-slate-900 dark:text-white">
                    {lang === 'fr' ? 'Webflow, Wix, Squarespace, Tag Manager :' : 'Webflow, Wix, Squarespace, Tag Manager:'}
                  </p>
                  <p>1. {lang === 'fr' ? 'Ouvrez les paramètres « Code personnalisé » ou « En-tête (Head) ».' : 'Open your "Custom Code" or "Head Code" settings.'}</p>
                  <p>2. {lang === 'fr' ? 'Collez la ligne unique et enregistrez sur toutes les pages publiques.' : 'Paste the unique line and apply it to all public pages.'}</p>
                  <p>3. {lang === 'fr' ? 'Publiez les modifications puis vérifiez l’installation.' : 'Publish your changes and verify installation.'}</p>
                </>
              )}
            </div>
          </div>

          {/* Verification feedback */}
          {feedback && (
            <div
              className={`rounded-xl border p-4 flex items-start gap-3 text-xs ${
                feedback.kind === 'ok'
                  ? 'border-emerald-200 dark:border-emerald-800/70 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                  : 'border-rose-200 dark:border-rose-800/70 bg-rose-50 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
              }`}
            >
              {feedback.kind === 'ok' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5">
                <p className="font-semibold">{feedback.title}</p>
                <p>{feedback.detail}</p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {alreadyAuthorized ? (lang === 'fr' ? 'Fermer' : 'Close') : lang === 'fr' ? 'Plus tard' : 'Later'}
          </button>

          {!alreadyAuthorized && (
            <button
              type="button"
              onClick={handleVerify}
              disabled={verifying}
              className="min-h-[40px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-4 h-4 ${verifying ? 'animate-spin' : ''}`} />
              <span>
                {verifying
                  ? lang === 'fr'
                    ? 'Vérification en cours…'
                    : 'Verifying…'
                  : lang === 'fr'
                    ? 'Vérifier & autoriser mon site'
                    : 'Verify & authorize my site'}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
