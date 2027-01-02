import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';

interface AutoScrollCarouselProps {
  children: React.ReactNode[];
  /** Auto-advance interval in milliseconds (default 3800ms) */
  intervalMs?: number;
  /** Desktop grid/layout classes applied at breakpoint and above */
  desktopClassName?: string;
  /** Mobile item width class (default w-[84vw] max-w-[330px]) */
  mobileItemClassName?: string;
  /** Breakpoint where carousel turns into desktop layout */
  desktopBreakpoint?: 'md' | 'lg';
  /** Extra classes on outer wrapper */
  className?: string;
  /** Gap class on mobile flex track */
  mobileGapClassName?: string;
  /** Optional accent bar color */
  accentClassName?: string;
  /** Controlled active index (optional) */
  activeIndex?: number;
  /** Callback when active index changes */
  onActiveIndexChange?: (idx: number) => void;
  /** Accessible label */
  ariaLabel?: string;
  /** Show compact play/pause + arrows controls next to scrollbar */
  showControls?: boolean;
  /** Bleed track horizontally to viewport edges on mobile */
  bleedMobile?: boolean;
  /** Disable auto-scroll when true */
  paused?: boolean;
}

/**
 * Native mobile horizontal carousel with:
 * - Right-to-left smooth auto-scroll when visible in viewport (loops seamlessly at the end)
 * - Manual touch swipe & drag that temporarily pauses auto-scroll then gracefully resumes
 * - Sleek animated progress scrollbar showing position and timer fill
 * - Turns seamlessly into normal grid/stack on desktop (md+ or lg+)
 */
export const AutoScrollCarousel: React.FC<AutoScrollCarouselProps> = ({
  children,
  intervalMs = 3800,
  desktopClassName = 'md:grid md:grid-cols-3 md:gap-6 md:overflow-visible',
  mobileItemClassName = 'w-[84vw] max-w-[336px]',
  desktopBreakpoint = 'md',
  className = '',
  mobileGapClassName = 'gap-3.5',
  accentClassName = 'bg-teal-500',
  activeIndex: controlledIndex,
  onActiveIndexChange,
  ariaLabel,
  showControls = true,
  bleedMobile = true,
  paused = false,
}) => {
  const count = children.length;
  const trackRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const isUserScrollingRef = useRef(false);
  const [internalIdx, setInternalIdx] = useState(0);
  const [inView, setInView] = useState(false);
  const [userPaused, setUserPaused] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const [scrollPct, setScrollPct] = useState(0);
  const [cycleKey, setCycleKey] = useState(0);

  const activeIdx = controlledIndex !== undefined ? controlledIndex : internalIdx;
  const bpHidden = desktopBreakpoint === 'lg' ? 'lg:hidden' : 'md:hidden';
  const bpResetTrack =
    desktopBreakpoint === 'lg'
      ? 'lg:mx-0 lg:px-0 lg:pb-0 lg:overflow-visible'
      : 'md:mx-0 md:px-0 md:pb-0 md:overflow-visible';
  const bpResetItem =
    desktopBreakpoint === 'lg'
      ? 'lg:w-auto lg:max-w-none lg:shrink'
      : 'md:w-auto md:max-w-none md:shrink';

  const setIdx = useCallback(
    (next: number) => {
      const clamped = ((next % Math.max(1, count)) + Math.max(1, count)) % Math.max(1, count);
      if (controlledIndex === undefined) setInternalIdx(clamped);
      onActiveIndexChange?.(clamped);
    },
    [controlledIndex, count, onActiveIndexChange]
  );

  const scrollToSlide = useCallback((idx: number, smooth = true) => {
    const el = trackRef.current;
    if (!el) return;
    // Only auto-scroll on mobile carousel mode
    const child = el.children[idx] as HTMLElement | undefined;
    if (!child) return;
    const isHorizontalOverflow = el.scrollWidth > el.clientWidth + 4;
    if (!isHorizontalOverflow) return;
    const left = Math.max(0, child.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft || '0'));
    el.scrollTo({ left, behavior: smooth ? 'smooth' : 'auto' });
  }, []);

  // Track viewport visibility so off-screen carousels don't waste timers
  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.2 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  // Sync when controlledIndex changes externally
  useEffect(() => {
    if (controlledIndex === undefined) return;
    scrollToSlide(controlledIndex, true);
    setCycleKey((k) => k + 1);
  }, [controlledIndex, scrollToSlide]);

  // Auto-advance timer
  useEffect(() => {
    if (count <= 1 || !inView || paused || userPaused || touchPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const el = trackRef.current;
      if (!el || el.scrollWidth <= el.clientWidth + 4) return;
      const next = (activeIdx + 1) % count;
      setIdx(next);
      scrollToSlide(next, true);
      setCycleKey((k) => k + 1);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeIdx, count, inView, intervalMs, paused, scrollToSlide, setIdx, touchPaused, userPaused]);

  const handleScroll = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const maxScroll = Math.max(1, el.scrollWidth - el.clientWidth);
    const pct = Math.min(100, Math.max(0, (el.scrollLeft / maxScroll) * 100));
    setScrollPct(pct);

    if (isUserScrollingRef.current && count > 1) {
      // Find closest card to current scrollLeft
      let closest = 0;
      let minDist = Infinity;
      const pad = parseFloat(getComputedStyle(el).paddingLeft || '0');
      for (let i = 0; i < el.children.length; i += 1) {
        const child = el.children[i] as HTMLElement;
        const dist = Math.abs(child.offsetLeft - pad - el.scrollLeft);
        if (dist < minDist) {
          minDist = dist;
          closest = i;
        }
      }
      if (closest !== activeIdx) {
        setIdx(closest);
      }
    }
  }, [activeIdx, count, setIdx]);

  const handleInteractionStart = () => {
    isUserScrollingRef.current = true;
    setTouchPaused(true);
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
  };

  const handleInteractionEnd = () => {
    if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    resumeTimerRef.current = window.setTimeout(() => {
      isUserScrollingRef.current = false;
      setTouchPaused(false);
      setCycleKey((k) => k + 1);
    }, 4200);
  };

  useEffect(() => {
    return () => {
      if (resumeTimerRef.current) window.clearTimeout(resumeTimerRef.current);
    };
  }, []);

  if (count === 0) return null;

  const isAutoActive = inView && !paused && !userPaused && !touchPaused && count > 1;
  const thumbWidthPct = Math.max(18, Math.round(100 / count));
  const thumbLeftPct = ((100 - thumbWidthPct) * scrollPct) / 100;

  return (
    <div ref={wrapRef} className={`w-full min-w-0 ${className}`} aria-label={ariaLabel}>
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onTouchStart={handleInteractionStart}
        onTouchEnd={handleInteractionEnd}
        onPointerDown={handleInteractionStart}
        onPointerUp={handleInteractionEnd}
        onMouseEnter={() => setTouchPaused(true)}
        onMouseLeave={() => {
          if (!isUserScrollingRef.current) setTouchPaused(false);
        }}
        className={`flex items-stretch overflow-x-auto gseo-snap-x gseo-no-scrollbar scroll-smooth ${mobileGapClassName} ${
          bleedMobile ? '-mx-4 px-4 pb-1' : 'pb-1'
        } ${bpResetTrack} ${desktopClassName}`}
      >
        {children.map((child, idx) => (
          <div
            key={idx}
            className={`gseo-snap-start shrink-0 flex flex-col ${mobileItemClassName} ${bpResetItem}`}
          >
            {child}
          </div>
        ))}
      </div>

      {/* Sleek Animated Scrollbar + Touch Controls (mobile only) */}
      {count > 1 && (
        <div className={`${bpHidden} mt-3 flex items-center gap-3`}>
          {/* Interactive animated scrollbar rail */}
          <div className="flex-1 flex flex-col gap-1.5">
            <div className="relative h-1.5 w-full rounded-full bg-slate-200/90 dark:bg-slate-800 overflow-hidden">
              <div
                style={{
                  width: `${thumbWidthPct}%`,
                  transform: `translate3d(${(thumbLeftPct / thumbWidthPct) * 100}%, 0, 0)`,
                }}
                className={`absolute inset-y-0 left-0 rounded-full transition-transform duration-150 ${accentClassName} opacity-85`}
              >
                {isAutoActive && (
                  <span
                    key={cycleKey}
                    style={{ animationDuration: `${intervalMs}ms` }}
                    className="block h-full w-full bg-white/40 gseo-progress-fill"
                  />
                )}
              </div>
            </div>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {children.map((_, idx) => {
                  const active = idx === activeIdx;
                  return (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Aller à l'élément ${idx + 1} sur ${count}`}
                      onClick={() => {
                        setIdx(idx);
                        scrollToSlide(idx, true);
                        setCycleKey((k) => k + 1);
                      }}
                      className={`h-1.5 rounded-full transition-all duration-300 ${
                        active ? `w-5 ${accentClassName}` : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                      }`}
                    />
                  );
                })}
              </div>
              <span className="font-mono text-[10px] tabular-nums text-slate-400 dark:text-slate-500">
                {activeIdx + 1}/{count}
              </span>
            </div>
          </div>

          {showControls && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                aria-label="Précédent"
                onClick={() => {
                  const prev = (activeIdx - 1 + count) % count;
                  setIdx(prev);
                  scrollToSlide(prev, true);
                  setCycleKey((k) => k + 1);
                }}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center active:scale-95 transition-transform"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                aria-label={userPaused ? 'Reprendre le défilement' : 'Mettre en pause'}
                onClick={() => setUserPaused((p) => !p)}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center active:scale-95 transition-transform"
              >
                {userPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              </button>
              <button
                type="button"
                aria-label="Suivant"
                onClick={() => {
                  const next = (activeIdx + 1) % count;
                  setIdx(next);
                  scrollToSlide(next, true);
                  setCycleKey((k) => k + 1);
                }}
                className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 inline-flex items-center justify-center active:scale-95 transition-transform"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

interface AutoScrollTabStripProps<T extends string> {
  items: Array<{ id: T; content: React.ReactNode }>;
  activeId: T;
  onSelect: (id: T) => void;
  /** Desktop container classes (overrides flex track on sm/md/lg) */
  desktopClassName?: string;
  /** Breakpoint where desktop layout applies */
  desktopBreakpoint?: 'sm' | 'md' | 'lg';
  /** Auto-cycle tabs on mobile? (also triggers parent onSelect) */
  autoCycleMs?: number;
  /** Pause auto-cycle */
  paused?: boolean;
  /** Accent bar color for scrollbar indicator */
  accentClassName?: string;
  className?: string;
  trackClassName?: string;
  ariaLabel?: string;
  /** Hide custom progress rail on desktop */
  hideRailOnDesktop?: boolean;
}

/**
 * Single-line horizontal tab strip that automatically scrolls right-to-left
 * to bring the active title into view (and smoothly loops back at the end).
 */
export function AutoScrollTabStrip<T extends string>({
  items,
  activeId,
  onSelect,
  desktopClassName = '',
  desktopBreakpoint = 'sm',
  autoCycleMs,
  paused = false,
  accentClassName = 'bg-teal-500',
  className = '',
  trackClassName = 'gap-1.5',
  ariaLabel,
  hideRailOnDesktop = true,
}: AutoScrollTabStripProps<T>) {
  const trackRef = useRef<HTMLDivElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [inView, setInView] = useState(false);
  const [touchPaused, setTouchPaused] = useState(false);
  const resumeRef = useRef<number | null>(null);
  const [scrollPct, setScrollPct] = useState(0);

  const activeIndex = Math.max(0, items.findIndex((i) => i.id === activeId));
  const bpHidden =
    desktopBreakpoint === 'lg'
      ? 'lg:hidden'
      : desktopBreakpoint === 'md'
        ? 'md:hidden'
        : 'sm:hidden';

  useEffect(() => {
    const node = wrapRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }
    const obs = new IntersectionObserver(
      ([entry]) => setInView(entry.isIntersecting),
      { threshold: 0.15 }
    );
    obs.observe(node);
    return () => obs.disconnect();
  }, []);

  // Scroll the active tab smoothly into center/view whenever activeId changes
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const child = el.children[activeIndex] as HTMLElement | undefined;
    if (!child) return;
    const targetLeft = Math.max(0, child.offsetLeft - el.clientWidth / 2 + child.clientWidth / 2);
    el.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }, [activeIndex, items.length]);

  // Optional auto-cycle right-to-left loop
  useEffect(() => {
    if (!autoCycleMs || items.length <= 1 || !inView || paused || touchPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const id = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      const nextIdx = (activeIndex + 1) % items.length;
      onSelect(items[nextIdx].id);
    }, autoCycleMs);
    return () => window.clearInterval(id);
  }, [activeIndex, autoCycleMs, inView, items, onSelect, paused, touchPaused]);

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el) return;
    const max = Math.max(1, el.scrollWidth - el.clientWidth);
    setScrollPct(Math.min(100, Math.max(0, (el.scrollLeft / max) * 100)));
  };

  const pauseBriefly = () => {
    setTouchPaused(true);
    if (resumeRef.current) window.clearTimeout(resumeRef.current);
  };

  const resumeLater = () => {
    if (resumeRef.current) window.clearTimeout(resumeRef.current);
    resumeRef.current = window.setTimeout(() => setTouchPaused(false), 5500);
  };

  useEffect(() => {
    return () => {
      if (resumeRef.current) window.clearTimeout(resumeRef.current);
    };
  }, []);

  const progressPct = items.length > 1 ? ((activeIndex + 1) / items.length) * 100 : 100;

  return (
    <div ref={wrapRef} className={`w-full min-w-0 ${className}`}>
      <div
        ref={trackRef}
        role="tablist"
        aria-label={ariaLabel}
        onScroll={handleScroll}
        onTouchStart={pauseBriefly}
        onTouchEnd={resumeLater}
        onMouseEnter={() => setTouchPaused(true)}
        onMouseLeave={() => setTouchPaused(false)}
        className={`flex flex-nowrap items-center overflow-x-auto gseo-no-scrollbar scroll-smooth ${trackClassName} ${desktopClassName}`}
      >
        {items.map((item) => (
          <React.Fragment key={item.id}>{item.content}</React.Fragment>
        ))}
      </div>

      {/* Thin live scroll progress indicator */}
      {items.length > 1 && (
        <div className={`${hideRailOnDesktop ? bpHidden : ''} mt-1.5 px-1`}>
          <div className="relative h-1 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              style={{
                width: `${Math.max(20, Math.round(100 / items.length))}%`,
                transform: `translate3d(${
                  (Math.max(0, Math.min(100, scrollPct > 0 ? scrollPct : progressPct - 100 / items.length)) /
                    100) *
                  ((items.length - 1) * 100)
                }%, 0, 0)`,
              }}
              className={`absolute inset-y-0 left-0 rounded-full transition-transform duration-300 ${accentClassName} opacity-80`}
            />
          </div>
        </div>
      )}
    </div>
  );
}
