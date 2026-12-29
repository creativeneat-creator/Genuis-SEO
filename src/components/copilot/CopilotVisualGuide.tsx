import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Compass, Volume2, X } from 'lucide-react';
import { COPILOT_UI_COPY, isRtlLang, normalizeCopilotLang } from '../../../shared/copilotLang';
import type { Lang } from '../../../shared/types';
import { useCopilot } from '../../lib/copilot';
import { COPILOT_GUIDES, getLocalizedGuideStep } from '../../lib/copilotGuides';
import { useCopilotVoice } from '../../lib/useCopilotVoice';

interface TargetRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface CopilotVisualGuideProps {
  lang: Lang;
}

/**
 * Non-intrusive "GPS Visuel":
 * - ZERO dark backdrop / ZERO blocking modal.
 * - Floating curved animated arrow + compact tooltip capsule next to the real element.
 * - Auto-repositions on scroll/resize and auto-advances when the user actually clicks the pointed element.
 */
export function CopilotVisualGuide({ lang }: CopilotVisualGuideProps) {
  const copilot = useCopilot();
  const displayLang = normalizeCopilotLang(copilot.activeReplyLang || lang, 'fr');
  const ui = COPILOT_UI_COPY[displayLang] || COPILOT_UI_COPY.fr;
  const rtl = isRtlLang(displayLang);
  const voice = useCopilotVoice(displayLang, copilot.permissions.voiceSpeed || 1.0);
  const [rect, setRect] = useState<TargetRect | null>(null);
  const [targetMissing, setTargetMissing] = useState(false);

  const guide = copilot.activeGuideId ? COPILOT_GUIDES[copilot.activeGuideId] : null;
  const steps = guide?.steps || [];
  const step = steps[copilot.activeGuideStepIndex] || null;

  useEffect(() => {
    if (!guide || !step || copilot.permissions.visualGuideEnabled === false) {
      setRect(null);
      setTargetMissing(false);
      return;
    }

    let targetEl: HTMLElement | null = null;
    let rafId = 0;

    const findVisibleTarget = (): HTMLElement | null => {
      const nodes = Array.from(document.querySelectorAll<HTMLElement>(step.selector));
      for (const node of nodes) {
        const box = node.getBoundingClientRect();
        if (box.width > 0 && box.height > 0) return node;
      }
      return null;
    };

    const syncRect = () => {
      targetEl = findVisibleTarget();
      if (!targetEl) {
        setRect(null);
        setTargetMissing(true);
        return;
      }
      setTargetMissing(false);
      const box = targetEl.getBoundingClientRect();
      setRect({
        top: box.top,
        left: box.left,
        width: box.width,
        height: box.height,
      });
    };

    // Wait briefly after view navigation so DOM settles
    const initTimer = window.setTimeout(() => {
      const found = findVisibleTarget();
      if (found) {
        found.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
      syncRect();
    }, 120);

    const onScrollOrResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(syncRect);
    };

    const onDocumentClick = (ev: MouseEvent) => {
      if (!step.advanceOnClick) return;
      const el = findVisibleTarget();
      if (el && ev.target instanceof Node && el.contains(ev.target)) {
        window.setTimeout(() => copilot.nextGuideStep(steps.length), 160);
      }
    };

    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    document.addEventListener('click', onDocumentClick, true);
    const poll = window.setInterval(syncRect, 450);

    return () => {
      window.clearTimeout(initTimer);
      window.clearInterval(poll);
      cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, [guide, step, steps.length, copilot.activeGuideStepIndex, copilot.permissions.visualGuideEnabled, copilot]);

  if (copilot.guideCompleted) {
    return (
      <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] pointer-events-none">
        <div dir={rtl ? 'rtl' : 'ltr'} className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl border border-emerald-500/40 bg-white/95 dark:bg-[#0D1320]/95 backdrop-blur-md shadow-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          <span>{ui.guideDone}</span>
        </div>
      </div>
    );
  }

  if (!guide || !step || copilot.permissions.visualGuideEnabled === false) {
    return null;
  }

  const { title, tip, spoken } = getLocalizedGuideStep(step, displayLang);
  const isLast = copilot.activeGuideStepIndex >= steps.length - 1;

  // Fallback compact bottom-left floating card if the anchor isn't visible (e.g. mobile collapsed sidebar)
  if (!rect || targetMissing) {
    return (
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="fixed bottom-20 lg:bottom-6 left-4 z-[60] max-w-xs w-[calc(100vw-2rem)] rounded-2xl border border-teal-500/40 bg-white/95 dark:bg-[#0D1320]/95 backdrop-blur-md shadow-xl p-3.5 pointer-events-auto"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-teal-600 dark:text-teal-400">
            <Compass className="w-3.5 h-3.5" />
            <span>
              {copilot.activeGuideStepIndex + 1}/{steps.length} · {title}
            </span>
          </div>
          <button
            type="button"
            onClick={() => copilot.stopGuide()}
            aria-label={ui.guideClose}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 leading-snug">{tip}</p>
        {typeof window !== 'undefined' && window.innerWidth < 1024 && step.selector.includes('nav-') && (
          <p className="text-[10px] text-teal-600 dark:text-teal-400 mt-1.5 font-medium">
            {ui.guideMobileTip}
          </p>
        )}
        <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => copilot.dismissGuide(guide.id)}
            className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline"
          >
            {ui.guideNeverHere}
          </button>
          <button
            type="button"
            onClick={() => copilot.nextGuideStep(steps.length)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold"
          >
            <span>{isLast ? ui.guideDone : ui.guideNext}</span>
            {!isLast && <ArrowRight className="w-3 h-3" />}
          </button>
        </div>
      </div>
    );
  }

  // Compute non-overlapping placement next to the real target
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const cardW = Math.min(280, vw - 24);
  const cardH = 148;
  const gap = 36;

  let side: 'right' | 'left' | 'bottom' | 'top' = step.preferredSide || 'bottom';
  if (side === 'right' && rect.left + rect.width + gap + cardW > vw - 12) side = 'bottom';
  if (side === 'left' && rect.left - gap - cardW < 12) side = 'bottom';
  if (side === 'bottom' && rect.top + rect.height + gap + cardH > vh - 12) side = 'top';
  if (side === 'top' && rect.top - gap - cardH < 12) side = 'right';

  let cardLeft = rect.left;
  let cardTop = rect.top + rect.height + gap;
  let startX = 0;
  let startY = 0;
  let endX = 0;
  let endY = 0;

  if (side === 'right') {
    cardLeft = Math.min(vw - cardW - 12, rect.left + rect.width + gap);
    cardTop = Math.max(12, Math.min(vh - cardH - 12, rect.top + rect.height / 2 - cardH / 2));
    startX = cardLeft;
    startY = Math.max(cardTop + 20, Math.min(cardTop + cardH - 20, rect.top + rect.height / 2));
    endX = rect.left + rect.width + 8;
    endY = rect.top + rect.height / 2;
  } else if (side === 'left') {
    cardLeft = Math.max(12, rect.left - gap - cardW);
    cardTop = Math.max(12, Math.min(vh - cardH - 12, rect.top + rect.height / 2 - cardH / 2));
    startX = cardLeft + cardW;
    startY = Math.max(cardTop + 20, Math.min(cardTop + cardH - 20, rect.top + rect.height / 2));
    endX = rect.left - 8;
    endY = rect.top + rect.height / 2;
  } else if (side === 'top') {
    cardLeft = Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2));
    cardTop = Math.max(12, rect.top - gap - cardH);
    startX = Math.max(cardLeft + 24, Math.min(cardLeft + cardW - 24, rect.left + rect.width / 2));
    startY = cardTop + cardH;
    endX = rect.left + rect.width / 2;
    endY = rect.top - 8;
  } else {
    cardLeft = Math.max(12, Math.min(vw - cardW - 12, rect.left + rect.width / 2 - cardW / 2));
    cardTop = Math.min(vh - cardH - 12, rect.top + rect.height + gap);
    startX = Math.max(cardLeft + 24, Math.min(cardLeft + cardW - 24, rect.left + rect.width / 2));
    startY = cardTop;
    endX = rect.left + rect.width / 2;
    endY = rect.top + rect.height + 8;
  }

  const midX = (startX + endX) / 2;
  const midY = (startY + endY) / 2 - (side === 'left' || side === 'right' ? 18 : 0);
  const ctrlX = side === 'left' || side === 'right' ? midX : midX + 16;
  const ctrlY = side === 'left' || side === 'right' ? midY : midY;

  return (
    <div className="fixed inset-0 z-[60] pointer-events-none" aria-live="polite">
      {/* Subtle non-blocking highlight ring around target */}
      <div
        className="fixed rounded-xl ring-2 ring-teal-500 ring-offset-2 ring-offset-transparent shadow-[0_0_0_4px_rgba(20,184,166,0.18)] transition-all duration-200 pointer-events-none animate-pulse"
        style={{
          top: rect.top - 4,
          left: rect.left - 4,
          width: rect.width + 8,
          height: rect.height + 8,
        }}
      />

      {/* Animated curved arrow connecting pill to real target */}
      <svg className="fixed inset-0 w-full h-full pointer-events-none">
        <defs>
          <marker
            id="gseo-guide-arrow"
            markerWidth="9"
            markerHeight="9"
            refX="7"
            refY="4.5"
            orient="auto"
          >
            <path d="M0,1 L8,4.5 L0,8 Z" fill="#14b8a6" />
          </marker>
        </defs>
        <path
          d={`M ${startX} ${startY} Q ${ctrlX} ${ctrlY} ${endX} ${endY}`}
          fill="none"
          stroke="#14b8a6"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeDasharray="6 4"
          markerEnd="url(#gseo-guide-arrow)"
        />
      </svg>

      {/* Compact translucent capsule */}
      <div
        dir={rtl ? 'rtl' : 'ltr'}
        className="fixed pointer-events-auto rounded-2xl border border-teal-500/45 bg-white/95 dark:bg-[#0D1320]/95 backdrop-blur-md shadow-2xl p-3.5 transition-all duration-200"
        style={{ top: cardTop, left: cardLeft, width: cardW }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="inline-flex items-center justify-center px-1.5 py-0.5 rounded-md bg-teal-600/15 text-teal-700 dark:text-teal-300 font-mono text-[10px] font-bold shrink-0">
              {copilot.activeGuideStepIndex + 1}/{steps.length}
            </span>
            <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{title}</p>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            {voice.ttsSupported && (
              <button
                type="button"
                onClick={() => voice.speak(`guide_${step.id}`, spoken, undefined, displayLang)}
                title={ui.listen}
                className="p-1 rounded-md text-slate-400 hover:text-teal-600"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => copilot.stopGuide()}
              title={ui.guideClose}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1.5 leading-snug">{tip}</p>

        <div className="flex items-center justify-between gap-2 mt-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => copilot.dismissGuide(guide.id)}
            className="text-[10px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 underline"
          >
            {ui.guideNeverHere}
          </button>
          <button
            type="button"
            onClick={() => copilot.nextGuideStep(steps.length)}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold"
          >
            <span>{isLast ? ui.guideDone : ui.guideSkip}</span>
            {!isLast && <ArrowRight className="w-3 h-3" />}
          </button>
        </div>
      </div>
    </div>
  );
}
