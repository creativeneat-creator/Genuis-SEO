import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Download,
  Globe,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { Lang, SiteIdentityConfig } from '../../shared/types';
import { api } from '../lib/api';
import { ExplorerButton } from './ExplorerButton';

interface PublicExtensionPageProps {
  lang: Lang;
  identity?: SiteIdentityConfig;
  userEmail?: string;
  onBackHome: () => void;
  onEnterWorkspace: () => void;
  onOpenExplorer?: () => void;
}

const UNINSTALL_REASONS = [
  { code: 'no_longer_needed', label: 'Je n’en ai plus besoin pour le moment' },
  { code: 'too_complex', label: 'Trop complexe / difficile à configurer' },
  { code: 'missing_feature', label: 'Fonctionnalité manquante' },
  { code: 'bug_issue', label: 'Bug ou problème technique' },
  { code: 'performance_conflict', label: 'Ralentissement ou conflit constaté' },
  { code: 'using_alternative', label: 'J’utilise une autre solution' },
  { code: 'temporary_test', label: 'Installation temporaire / test terminé' },
  { code: 'other', label: 'Autre motif' },
];

export const PublicExtensionPage: React.FC<PublicExtensionPageProps> = ({
  lang,
  identity,
  userEmail,
  onBackHome,
  onEnterWorkspace,
  onOpenExplorer,
}) => {
  const [info, setInfo] = useState<{
    version: string;
    browsers: string[];
    chromium: { filename: string; sizeBytes: number; sha256: string; downloadUrl: string };
    firefox: { filename: string; sizeBytes: number; sha256: string; downloadUrl: string };
    features: string[];
  } | null>(null);
  const [target, setTarget] = useState<'chromium' | 'firefox'>('chromium');

  useEffect(() => {
    api
      .getExtensionInfo()
      .then((res) => setInfo(res))
      .catch(() => {});
  }, []);

  const brandName = identity?.siteName || 'Genuis SEO';
  const chromiumUrl = '/api/extension/download?browser=chromium';
  const firefoxUrl = '/api/extension/download?browser=firefox';

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-teal-600"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'fr' ? 'Retour à l’accueil' : 'Back home'}</span>
          </button>
          <div className="flex items-center gap-2">
            {onOpenExplorer && <ExplorerButton onClick={onOpenExplorer} />}
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="min-h-[38px] px-4 rounded-xl bg-slate-950 dark:bg-white text-white dark:text-slate-950 text-xs font-semibold"
            >
              {lang === 'fr' ? 'Ouvrir le Cockpit' : 'Open Cockpit'}
            </button>
          </div>
        </div>

        <div className="rounded-3xl bg-gradient-to-br from-slate-950 via-slate-900 to-teal-900 text-white p-8 sm:p-10 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-teal-300 text-xs font-semibold">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Extension Navigateur Multi-Plateformes · v{info?.version || '1.0.0'}</span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold leading-tight">
            {brandName} dans tous vos navigateurs
          </h1>
          <p className="text-sm sm:text-base text-slate-300 max-w-2xl">
            Auditez n’importe quelle page web ou vidéo YouTube en 1 clic sans quitter votre onglet : balises, structure,
            liens, langue détectée, aperçu Google et synchronisation directe avec votre tableau de bord.
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                api
                  .downloadVerifiedZip(chromiumUrl, `genuis-seo-extension-chromium-${info?.version || '1.1.0'}.zip`)
                  .catch((err) => {
                    const el = document.getElementById('gseo-ext-dl-err');
                    if (el) el.textContent = err instanceof Error ? err.message : 'Téléchargement impossible.';
                  });
              }}
              className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-bold text-sm transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Chrome / Edge / Brave / Opera / Vivaldi / Arc</span>
            </button>
            <button
              type="button"
              onClick={() => {
                api
                  .downloadVerifiedZip(firefoxUrl, `genuis-seo-extension-firefox-${info?.version || '1.1.0'}.zip`)
                  .catch((err) => {
                    const el = document.getElementById('gseo-ext-dl-err');
                    if (el) el.textContent = err instanceof Error ? err.message : 'Téléchargement impossible.';
                  });
              }}
              className="inline-flex items-center gap-2 min-h-[46px] px-5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm transition-colors"
            >
              <Globe className="w-4 h-4" />
              <span>Firefox</span>
            </button>
          </div>
          <p id="gseo-ext-dl-err" className="text-xs text-rose-300" />
          {info && (
            <p className="text-[11px] text-slate-400 font-mono">
              Chromium : {Math.round(info.chromium.sizeBytes / 1024)} Ko · Firefox : {Math.round(info.firefox.sizeBytes / 1024)} Ko
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <h2 className="text-base font-bold">Ce que fait l’extension</h2>
            <ul className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
              {(info?.features || [
                'Audit SEO instantané en 1 clic sur l’onglet actif',
                'Détection de la langue & rapport multilingue (FR, EN, ES, PT, AR)',
                'Inspecteur de liens internes, externes, nofollow et images alt',
                'Aperçu Google SERP et mode Studio Vidéo automatique sur YouTube',
                'Export JSON & envoi en 1 clic vers le tableau de bord',
              ]).map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold">Installation en 3 étapes</h2>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setTarget('chromium')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    target === 'chromium' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Chromium
                </button>
                <button
                  type="button"
                  onClick={() => setTarget('firefox')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    target === 'firefox' ? 'bg-teal-600 text-white' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Firefox
                </button>
              </div>
            </div>
            <ol className="space-y-3 text-xs text-slate-700 dark:text-slate-300 list-decimal list-inside">
              <li>Téléchargez le ZIP correspondant puis décompressez-le dans un dossier permanent.</li>
              {target === 'chromium' ? (
                <>
                  <li>Ouvrez <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">chrome://extensions</code> (ou Edge / Brave / Opera).</li>
                  <li>Activez le <strong>Mode développeur</strong>, cliquez sur <strong>Charger l’extension non empaquetée</strong> et sélectionnez le dossier.</li>
                </>
              ) : (
                <>
                  <li>Ouvrez <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">about:debugging#/runtime/this-firefox</code>.</li>
                  <li>Cliquez sur <strong>Charger un module complémentaire temporaire…</strong> et sélectionnez <code className="font-mono">manifest.json</code>.</li>
                </>
              )}
            </ol>
            <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900 p-3 flex items-start gap-2 text-[11.5px] text-emerald-800 dark:text-emerald-200">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              <span>Respect de la vie privée : l’extension analyse uniquement la page active lorsque vous cliquez sur son icône.</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const ExtensionFeedbackPage: React.FC<{ onBackHome: () => void }> = ({ onBackHome }) => {
  const params = new URLSearchParams(window.location.search);
  const extId = params.get('extId') || 'ext_unknown';
  const browser = params.get('browser') || 'other';
  const version = params.get('v') || '1.0.0';
  const email = params.get('email') || '';

  const [reasonCode, setReasonCode] = useState('');
  const [reasonText, setReasonText] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  // Record the uninstall event automatically on page open (once)
  useEffect(() => {
    api
      .submitLifecycleFeedback({
        product: 'browser_extension',
        eventType: 'uninstall',
        instanceId: extId,
        userEmail: email || undefined,
        browser,
        pluginVersion: version,
        actionName: 'extension_uninstalled',
        source: 'feedback_page',
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.submitLifecycleFeedback({
        product: 'browser_extension',
        eventType: 'feedback',
        instanceId: extId,
        userEmail: email || undefined,
        browser,
        pluginVersion: version,
        reasonPhase: 'uninstall',
        reasonCode: reasonCode || undefined,
        reasonText: reasonText.trim() || undefined,
        actionName: 'uninstall_feedback',
        source: 'feedback_page',
      });
      setSent(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6 sm:p-8 shadow-xl space-y-5">
        {sent ? (
          <div className="text-center space-y-4 py-4">
            <CheckCircle2 className="w-12 h-12 text-teal-600 mx-auto" />
            <h1 className="text-xl font-bold">Merci pour votre retour !</h1>
            <p className="text-xs text-slate-500">Votre réponse a bien été enregistrée pour améliorer l’extension Genuis SEO.</p>
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[42px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold"
            >
              Retour à Genuis SEO
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <h1 className="text-xl font-bold">Désinstallation de l’extension</h1>
              <p className="text-xs text-slate-500 mt-1">
                Motif facultatif — dites-nous ce que nous pourrions améliorer ({browser} · v{version}).
              </p>
            </div>
            <div className="space-y-2 text-xs">
              {UNINSTALL_REASONS.map((r) => (
                <label
                  key={r.code}
                  className="flex items-center gap-2.5 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer hover:border-teal-500"
                >
                  <input
                    type="radio"
                    name="reason"
                    value={r.code}
                    checked={reasonCode === r.code}
                    onChange={() => setReasonCode(r.code)}
                  />
                  <span>{r.label}</span>
                </label>
              ))}
            </div>
            <textarea
              value={reasonText}
              onChange={(e) => setReasonText(e.target.value)}
              rows={3}
              placeholder="Ajoutez un commentaire libre (facultatif)…"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-3 text-xs"
            />
            <div className="flex flex-wrap justify-between gap-2 pt-2">
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Passer
              </button>
              <button
                type="submit"
                disabled={busy}
                className="min-h-[40px] px-5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold disabled:opacity-60"
              >
                {busy ? 'Envoi…' : 'Envoyer mon motif'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
