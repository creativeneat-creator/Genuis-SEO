import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import type { Lang } from '../../shared/types';

export const PWAInstallButton: React.FC<{ lang: Lang; compact?: boolean }> = ({ lang, compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        onClick={install}
        className={`flex items-center justify-center gap-2 rounded-lg border border-teal-500/40 bg-teal-600/10 text-teal-700 dark:text-teal-300 hover:bg-teal-600/20 transition-colors text-xs font-medium whitespace-nowrap shrink-0 ${
          compact ? 'px-3 min-h-[40px]' : 'w-full px-3 py-2 min-h-[44px]'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        <span>{lang === 'fr' ? 'Installer l’app' : 'Install App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          onClick={() => setShowIOSGuide(true)}
          className={`flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors text-xs font-medium whitespace-nowrap shrink-0 ${
            compact ? 'px-3 min-h-[40px]' : 'w-full px-3 py-2 min-h-[44px]'
          }`}
        >
          <Share className="w-3.5 h-3.5" />
          <span>{lang === 'fr' ? 'Ajouter à l’écran' : 'Add to Home'}</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-6">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  {lang === 'fr' ? 'Installer sur iPhone / iPad' : 'Install on iPhone / iPad'}
                </h3>
                <button
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Close"
                  className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {lang === 'fr'
                  ? '1. Touchez le bouton Partager dans Safari. 2. Faites défiler et choisissez « Sur l’écran d’accueil » pour lancer Genuis SEO en mode natif plein écran.'
                  : '1. Tap the Share button in Safari. 2. Scroll down and tap "Add to Home Screen" to launch Genuis SEO in native full-screen mode.'}
              </p>
              <button
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
              >
                {lang === 'fr' ? 'Compris' : 'Got it'}
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC<{ lang: Lang }> = ({ lang }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-20 md:bottom-4 left-4 right-4 md:right-auto z-50 flex items-center gap-2 rounded-xl bg-amber-600 px-4 py-2.5 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{lang === 'fr' ? 'Hors ligne — Données en cache affichées.' : 'Offline — Showing cached data.'}</span>
    </div>
  );
};
