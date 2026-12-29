import React, { useEffect } from 'react';
import { Compass } from 'lucide-react';
import { COPILOT_EXTRA_COPY, isRtlLang, normalizeCopilotLang } from '../../../shared/copilotLang';
import type { Lang } from '../../../shared/types';
import { useCopilot } from '../../lib/copilot';
import { CopilotPanel } from './CopilotPanel';

interface CopilotEdgeDockProps {
  lang: Lang;
}

/**
 * Ultra-discreet vertical linear dock pinned to the viewport edge (auto-mirrors for RTL).
 * - Rest state: razor-thin vertical rail (nearly invisible, pulses softly if critical alerts exist).
 * - Hover state: expands subtly to reveal the assistant icon, label, alert preview, and shortcut.
 * - Click or Ctrl+J / Cmd+J: opens the floating synchronized chat drawer without leaving the screen.
 */
export function CopilotEdgeDock({ lang }: CopilotEdgeDockProps) {
  const copilot = useCopilot();
  const activeLang = normalizeCopilotLang(copilot.activeReplyLang || lang, 'fr');
  const extra = COPILOT_EXTRA_COPY[activeLang] || COPILOT_EXTRA_COPY.fr;
  const rtl = isRtlLang(activeLang);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'j') {
        ev.preventDefault();
        copilot.toggleDock();
      } else if (ev.key === 'Escape' && copilot.dockOpen) {
        copilot.setDockOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [copilot]);

  const alertPreview =
    copilot.criticalCount > 0
      ? extra.criticalWord(copilot.criticalCount)
      : copilot.alertsCount > 0
        ? extra.alertWord(copilot.alertsCount)
        : 'Ctrl+J';

  return (
    <>
      {/* Vertical linear edge handle */}
      {!copilot.dockOpen && (
        <button
          type="button"
          onClick={() => copilot.setDockOpen(true)}
          aria-label={copilot.brandName}
          title={`${copilot.brandName} (Ctrl+J)`}
          className={`group fixed top-1/2 -translate-y-1/2 z-40 flex items-center focus:outline-none ${
            rtl ? 'left-0 flex-row-reverse justify-end' : 'right-0 justify-end'
          }`}
        >
          {/* Expanding hover pill */}
          <span
            dir={rtl ? 'rtl' : 'ltr'}
            className={`flex items-center gap-2 overflow-hidden max-w-0 opacity-0 group-hover:max-w-[260px] group-hover:opacity-100 group-focus-visible:max-w-[260px] group-focus-visible:opacity-100 transition-all duration-300 ease-out bg-white/95 dark:bg-[#0D1320]/95 backdrop-blur-md border border-slate-200 dark:border-slate-700 py-2.5 shadow-lg whitespace-nowrap ${
              rtl
                ? 'border-l-0 rounded-r-xl pr-3 pl-2.5'
                : 'border-r-0 rounded-l-xl pl-3 pr-2.5'
            }`}
          >
            <Compass className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {copilot.brandName}
              </span>
              <span
                className={`text-[10px] font-mono ${
                  copilot.criticalCount > 0
                    ? 'text-rose-600 dark:text-rose-400 font-semibold'
                    : 'text-slate-400'
                }`}
              >
                {alertPreview}
              </span>
            </span>
          </span>

          {/* Subtle resting vertical linear rail */}
          <span
            className={`relative block w-[5px] sm:w-[6px] h-28 sm:h-32 transition-all duration-300 group-hover:w-[7px] group-hover:h-11 ${
              rtl ? 'rounded-r-full' : 'rounded-l-full'
            } ${
              copilot.criticalCount > 0
                ? 'bg-gradient-to-b from-rose-500/80 via-teal-500 to-teal-400/80 shadow-[0_0_12px_rgba(20,184,166,0.55)] animate-pulse'
                : 'bg-gradient-to-b from-teal-500/35 via-teal-500/75 to-indigo-500/35 group-hover:from-teal-500 group-hover:to-teal-500'
            }`}
          />
        </button>
      )}

      {/* Floating synchronized chat bubble / drawer */}
      {copilot.dockOpen && (
        <div
          className={`fixed inset-0 sm:inset-auto sm:bottom-4 sm:top-16 z-50 flex flex-col sm:w-[400px] md:w-[420px] sm:max-h-[calc(100vh-5rem)] bg-white dark:bg-[#0D1320] sm:rounded-2xl shadow-2xl border-0 sm:border border-slate-200 dark:border-slate-700/80 overflow-hidden ${
            rtl ? 'sm:left-4' : 'sm:right-4'
          }`}
        >
          <CopilotPanel
            lang={lang}
            compact
            onClose={() => copilot.setDockOpen(false)}
          />
        </div>
      )}
    </>
  );
}
