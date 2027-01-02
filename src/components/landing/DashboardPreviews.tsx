import React, { useEffect, useMemo, useRef, useState } from 'react';
import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { feature } from 'topojson-client';
import type { Topology, GeometryCollection } from 'topojson-specification';
import type { FeatureCollection, Geometry } from 'geojson';
import worldAtlas from 'world-atlas/countries-50m.json';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  Crosshair,
  Eye,
  FilePlus2,
  FileText,
  GitCompare,
  Globe,
  Link2,
  MapPin,
  Monitor,
  MoveHorizontal,
  Navigation,
  Palette,
  PhoneCall,
  Plug,
  Plus,
  ScanSearch,
  Search,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Undo2,
  UserCog,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import type { Lang } from '../../../shared/types';
import { formatMoneyConverted } from '../../../shared/worldData';
import { useLocale } from '../../lib/locale';
import localBakeryImg from '../../assets/images/local_bakery_people_1798270444809.webp';
import localClinicImg from '../../assets/images/local_clinic_people_1798270443685.webp';
import localBoutiqueImg from '../../assets/images/local_boutique_people_1798270444984.webp';
import agencyTeamImg from '../../assets/images/agency_team_collab_1798270445122.webp';
import merchantHeroImg from '../../assets/images/merchant_phone_hero_1798270445675.webp';

export type PreviewXrayLens = 'speed' | 'structure' | 'links' | 'schema' | 'mobile';
export type SpotlightModuleKey =
  | 'analytics'
  | 'search'
  | 'keywords'
  | 'competitive'
  | 'comparator'
  | 'seoGeo'
  | 'competitors'
  | 'wordpress';
export type CockpitNavKey =
  | 'overview'
  | 'analytics'
  | 'search'
  | 'comparator'
  | 'audit'
  | 'keywords'
  | 'seoGeo'
  | 'competitive'
  | 'competitors'
  | 'fix'
  | 'wordpress'
  | 'local'
  | 'agency';

/* ---------- Lightweight Visibility & Live Motion Hooks ---------- */

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener?.('change', handler);
    return () => mq.removeEventListener?.('change', handler);
  }, []);
  return reduced;
}

function useInViewport(threshold = 0.18) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = useState(false);
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      setHasEntered(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setInView(entry.isIntersecting);
        if (entry.isIntersecting) setHasEntered(true);
      },
      { threshold }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, inView, hasEntered };
}

function useAnimatedCounter(target: number, active: boolean, durationMs = 950, decimals = 0): number {
  const reduced = usePrefersReducedMotion();
  const [value, setValue] = useState(reduced ? target : 0);
  const prevTargetRef = useRef(0);

  useEffect(() => {
    if (reduced) {
      setValue(target);
      prevTargetRef.current = target;
      return;
    }
    if (!active) return;

    const startVal = prevTargetRef.current;
    const diff = target - startVal;
    if (Math.abs(diff) < 0.001) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const startTs = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTs) / durationMs);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = startVal + diff * eased;
      setValue(decimals > 0 ? Number(current.toFixed(decimals)) : Math.round(current));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        setValue(target);
        prevTargetRef.current = target;
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [target, active, durationMs, decimals, reduced]);

  return value;
}

function useCycleIndex(length: number, intervalMs: number, active: boolean): number {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (!active || reduced || length <= 1) return;
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        setIndex((prev) => (prev + 1) % length);
      }
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [length, intervalMs, active, reduced]);

  return index;
}

/* ---------- Shared Preview Frame ---------- */

interface PreviewFrameProps {
  lang: Lang;
  urlLabel: string;
  sectionLabel: string;
  accent?: 'teal' | 'indigo' | 'amber';
  stageRef?: React.RefObject<HTMLDivElement | null>;
  paused?: boolean;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
  onMouseMove?: (e: React.MouseEvent<HTMLDivElement>) => void;
  tiltStyle?: React.CSSProperties;
  children: React.ReactNode;
}

function PreviewFrame({
  lang,
  urlLabel,
  sectionLabel,
  accent = 'teal',
  stageRef,
  paused = false,
  onMouseEnter,
  onMouseLeave,
  onMouseMove,
  tiltStyle,
  children,
}: PreviewFrameProps) {
  const isFr = lang === 'fr';
  const accentText =
    accent === 'amber'
      ? 'text-amber-700 dark:text-amber-400'
      : accent === 'indigo'
        ? 'text-indigo-700 dark:text-indigo-400'
        : 'text-teal-700 dark:text-teal-400';

  return (
    <div
      ref={stageRef}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onMouseMove={onMouseMove}
      style={tiltStyle}
      className={`w-full h-full flex flex-col bg-[#F8FAFC] dark:bg-[#0B101B] text-slate-900 dark:text-slate-100 select-none overflow-hidden transition-transform duration-300 ease-out will-change-transform ${
        paused ? 'gseo-paused' : ''
      }`}
    >
      {/* Faithful app chrome header */}
      <div className="h-9 shrink-0 px-3.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] flex items-center justify-between gap-3 text-[11px]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
            <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
            <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
          </div>
          <span className="text-slate-300 dark:text-slate-700">/</span>
          <span className={`font-semibold truncate transition-colors duration-500 ${accentText}`}>
            {sectionLabel}
          </span>
          <span className="hidden sm:inline text-slate-300 dark:text-slate-700">·</span>
          <span className="hidden sm:inline font-mono text-[10px] text-slate-500 dark:text-slate-400 truncate transition-opacity duration-300">
            {urlLabel}
          </span>
        </div>
        <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
          {isFr ? 'Aperçu animé' : 'Live preview'}
        </span>
      </div>

      {/* Main preview canvas */}
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row">{children}</div>
    </div>
  );
}

function MiniSidebar({
  lang,
  active,
  accent = 'teal',
  onSelect,
}: {
  lang: Lang;
  active: CockpitNavKey | 'comparator' | 'shield';
  accent?: 'teal' | 'indigo' | 'amber';
  onSelect?: (id: CockpitNavKey) => void;
}) {
  const isFr = lang === 'fr';
  const items: Array<{ id: CockpitNavKey; icon: React.ComponentType<{ className?: string }>; label: string }> = [
    { id: 'overview', icon: BarChart3, label: isFr ? 'Vue globale' : 'Overview' },
    { id: 'analytics', icon: Link2, label: isFr ? 'Analytique' : 'Analytics' },
    { id: 'search', icon: Search, label: 'Search+' },
    { id: 'comparator', icon: GitCompare, label: isFr ? 'Comparateur' : 'Comparator' },
    { id: 'audit', icon: ScanSearch, label: isFr ? 'Audit SEO' : 'SEO Audit' },
    { id: 'keywords', icon: Crosshair, label: 'Keyword' },
    { id: 'seoGeo', icon: Sparkles, label: isFr ? 'SEO & GEO' : 'SEO & GEO' },
    { id: 'competitive', icon: Eye, label: isFr ? 'Veille' : 'Watch' },
    { id: 'competitors', icon: TrendingUp, label: isFr ? 'Concurrents' : 'Competitors' },
    { id: 'fix', icon: Wrench, label: isFr ? 'Réparation' : 'Fix Engine' },
    { id: 'wordpress', icon: Plug, label: 'WordPress' },
    { id: 'local', icon: Store, label: 'Local' },
    { id: 'agency', icon: Building2, label: isFr ? 'Agence' : 'Agency' },
  ];

  const activeBg =
    accent === 'amber'
      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
      : accent === 'indigo'
        ? 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300'
        : 'bg-teal-500/15 text-teal-800 dark:text-teal-300';

  return (
    <aside className="flex flex-row sm:flex-col w-full sm:w-32 shrink-0 overflow-x-auto sm:overflow-y-auto border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-1.5 gap-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        const isActive =
          item.id === active ||
          (active === 'comparator' && item.id === 'comparator') ||
          (active === 'shield' && item.id === 'analytics');
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect?.(item.id)}
            aria-current={isActive ? 'page' : undefined}
            className={`shrink-0 sm:w-full text-left px-2 py-0.5 rounded-md flex items-center gap-1.5 text-[9.5px] font-medium whitespace-nowrap transition-colors ${
              onSelect ? 'cursor-pointer' : 'cursor-default'
            } ${
              isActive
                ? `${activeBg} font-semibold`
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-950 dark:hover:text-white'
            }`}
          >
            <Icon className="w-3 h-3 shrink-0" />
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </aside>
  );
}

function getCockpitChromeMeta(section: CockpitNavKey, lang: Lang): {
  sectionLabel: string;
  urlLabel: string;
  accent: 'teal' | 'indigo' | 'amber';
} {
  const isFr = lang === 'fr';
  switch (section) {
    case 'analytics':
      return {
        sectionLabel: 'Genuis Analytique',
        urlLabel: 'maboutique.example',
        accent: 'teal',
      };
    case 'search':
      return {
        sectionLabel: 'Genuis Search Console+',
        urlLabel: 'maboutique.example · Google · Bing · Yandex',
        accent: 'teal',
      };
    case 'comparator':
      return {
        sectionLabel: isFr ? 'Comparateur Multi-Sources' : 'Multi-Source Comparator',
        urlLabel: 'Genuis · GA4 · GSC · Bing · Yandex',
        accent: 'teal',
      };
    case 'audit':
      return {
        sectionLabel: isFr ? 'Audit SEO aux Rayons X' : 'X-Ray SEO Audit',
        urlLabel: 'maboutique.example',
        accent: 'teal',
      };
    case 'keywords':
      return {
        sectionLabel: 'Genuis Keyword',
        urlLabel: 'maboutique.example · Keyword Radar',
        accent: 'indigo',
      };
    case 'seoGeo':
      return {
        sectionLabel: isFr ? 'Suite SEO & GEO' : 'SEO & GEO Suite',
        urlLabel: 'Gemini · ChatGPT · Perplexity · Diff-Guard',
        accent: 'indigo',
      };
    case 'competitive':
      return {
        sectionLabel: isFr ? 'Veille Concurrentielle' : 'Competitive Watch',
        urlLabel: 'maboutique.example vs concurrents',
        accent: 'amber',
      };
    case 'competitors':
      return {
        sectionLabel: isFr ? 'Sites Concurrents' : 'Competitor Sites',
        urlLabel: 'GDA Score & Keyword Gap · 6 domaines',
        accent: 'amber',
      };
    case 'fix':
      return {
        sectionLabel: isFr ? 'Réparation 1-Clic' : '1-Click Fix Engine',
        urlLabel: 'maboutique.example',
        accent: 'teal',
      };
    case 'wordpress':
      return {
        sectionLabel: isFr ? 'Plugin WordPress V1.1' : 'WordPress Plugin V1.1',
        urlLabel: 'maboutique.example/wp-admin · Connecté',
        accent: 'indigo',
      };
    case 'local':
      return {
        sectionLabel: isFr ? 'Commerce Local & Radar' : 'Local SEO & Radar',
        urlLabel: 'Atelier Kora · 34 annuaires',
        accent: 'teal',
      };
    case 'agency':
      return {
        sectionLabel: isFr ? 'Espace Agence · Multi-sites' : 'Agency Studio · Multi-site',
        urlLabel: 'portal.agence-horizon.example',
        accent: 'amber',
      };
    case 'overview':
    default:
      return {
        sectionLabel: isFr ? 'Vue globale · Cockpit' : 'Overview · Main Cockpit',
        urlLabel: 'maboutique.example',
        accent: 'teal',
      };
  }
}

/* ---------- Shared Unified Inner Canvases (Atelier Kora Demo Dataset) ---------- */

function OverviewInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const liveTick = useCycleIndex(6, 3800, inView && !hovered);
  const seoScore = useAnimatedCounter(92, hasEntered, 850);
  const visits = useAnimatedCounter(14820 + liveTick * 3, hasEntered, 850);
  const calls = useAnimatedCounter(284 + Math.floor(liveTick / 2), hasEntered, 800);

  const events = isFr
    ? [
        { left: 'Image d’accueil compressée', right: '-94%' },
        { left: '3 liens cassés réparés', right: '301 OK' },
        { left: 'Requête « atelier couture »', right: '#6 → #2' },
        { left: 'Nouveau contact WhatsApp', right: '+42%' },
        { left: 'Temps mobile LCP optimisé', right: '1.5 s' },
        { left: 'QR code boutique scanné', right: '+49 visites' },
      ]
    : [
        { left: 'Hero image compressed', right: '-94%' },
        { left: '3 broken links repaired', right: '301 OK' },
        { left: 'Query “tailoring studio”', right: '#6 → #2' },
        { left: 'New WhatsApp inquiry', right: '+42%' },
        { left: 'Mobile LCP optimized', right: '1.5 s' },
        { left: 'In-store QR code scan', right: '+49 visits' },
      ];
  const evA = events[liveTick % events.length];
  const evB = events[(liveTick + 1) % events.length];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col gap-2.5 gseo-live-fade-in">
      <div className="flex-1 min-h-0 flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1 min-w-0 flex flex-col justify-between gap-2.5">
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {isFr ? 'Score SEO' : 'SEO Score'}
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                  {seoScore}
                </span>
                <span className="font-mono tabular-nums text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  +18
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {isFr ? 'Visites réelles' : 'Real visits'}
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-950 dark:text-white">
                  {visits.toLocaleString('fr-FR')}
                </span>
                <span className="font-mono tabular-nums text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  +31%
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5">
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                {isFr ? 'Appels & WA' : 'Calls & WA'}
              </p>
              <div className="mt-0.5 flex items-baseline gap-1.5">
                <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-950 dark:text-white">
                  {calls}
                </span>
                <span className="font-mono tabular-nums text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                  +42%
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 flex-1 min-h-[118px] flex flex-col justify-between overflow-hidden relative">
            <div className="flex items-center justify-between text-[10px] gap-2">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {isFr ? 'Croissance · 30 jours' : 'Growth · 30 days'}
              </span>
              <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
                {isFr ? 'Sans cookie' : 'Cookie-free'}
              </span>
            </div>
            <svg viewBox="0 0 360 72" className="w-full h-14 sm:h-16 mt-1 overflow-visible" preserveAspectRatio="none" aria-hidden="true">
              <defs>
                <linearGradient id="heroOverviewFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0.01" />
                </linearGradient>
              </defs>
              <path
                d="M0,58 L40,52 L80,55 L120,44 L160,39 L200,32 L240,26 L280,19 L320,14 L360,8 L360,72 L0,72 Z"
                fill="url(#heroOverviewFill)"
                className={hasEntered ? 'gseo-live-fade-in' : 'opacity-0'}
              />
              <path
                d="M0,58 L40,52 L80,55 L120,44 L160,39 L200,32 L240,26 L280,19 L320,14 L360,8"
                fill="none"
                stroke="#0D9488"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={hasEntered ? 'gseo-live-draw' : ''}
              />
              <path
                d="M0,65 L40,62 L80,63 L120,57 L160,55 L200,50 L240,48 L280,42 L320,40 L360,36"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="1.5"
                strokeDasharray="3 3"
                strokeLinecap="round"
              />
              {hasEntered && (
                <>
                  <circle cx="360" cy="8" r="6" fill="#0D9488" opacity="0.24" className="gseo-live-node-pulse" />
                  <circle cx="360" cy="8" r="3.2" fill="#0D9488" stroke="#ffffff" strokeWidth="1.5" />
                </>
              )}
            </svg>
          </div>
        </div>

        <div className="relative h-28 sm:h-auto sm:w-32 lg:w-36 shrink-0 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-900">
          <img
            src={merchantHeroImg}
            alt={
              isFr
                ? 'Commerçante consultant ses résultats locaux sur son téléphone'
                : 'Small business owner checking live local results on her smartphone'
            }
            referrerPolicy="no-referrer"
            className={`absolute inset-0 w-full h-full object-cover object-top transition-transform duration-1000 ease-out ${
              hovered ? 'scale-[1.06]' : 'scale-100'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-transparent" />
          <div className="relative h-full p-2.5 flex flex-col justify-end text-white">
            <p className="text-[9.5px] font-medium text-teal-200 truncate">
              {isFr ? 'Atelier Kora · Démo' : 'Kora Studio · Demo'}
            </p>
            <p className="font-mono tabular-nums text-xs sm:text-sm font-bold leading-tight mt-0.5">
              +{42 + (liveTick % 3)}%
            </p>
            <p className="text-[9px] text-slate-200 mt-0.5 truncate">
              {isFr ? 'appels directs' : 'direct calls'}
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-[10px]">
        <div
          key={`ovA-${liveTick}`}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-2.5 py-2 flex items-center justify-between gap-2 gseo-live-fade-in"
        >
          <span className="truncate font-medium text-slate-800 dark:text-slate-200">{evA.left}</span>
          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0 font-semibold">
            {evA.right}
          </span>
        </div>
        <div
          key={`ovB-${liveTick}`}
          className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-2.5 py-2 flex items-center justify-between gap-2 gseo-live-fade-in"
        >
          <span className="truncate font-medium text-slate-800 dark:text-slate-200">{evB.left}</span>
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
        </div>
      </div>
    </div>
  );
}

const PREVIEW_MAP_W = 540;
const PREVIEW_MAP_H = 260;

const PREVIEW_ISO_NUM_TO_ALPHA2: Record<string, string> = {
  '250': 'FR',
  '204': 'BJ',
  '384': 'CI',
  '124': 'CA',
  '056': 'BE',
  '686': 'SN',
  '840': 'US',
  '504': 'MA',
  '756': 'CH',
  '826': 'GB',
};

const PREVIEW_COUNTRY_LONLAT: Record<string, [number, number]> = {
  FR: [2.2, 46.6],
  BJ: [2.3, 9.3],
  CI: [-5.5, 7.5],
  CA: [-96.0, 56.0],
  BE: [4.5, 50.5],
  SN: [-14.4, 14.5],
  MA: [-7.1, 31.8],
};

let cachedPreviewMapData: {
  paths: Array<{ key: string; alpha2: string; name: string; d: string }>;
  pins: Record<string, [number, number]>;
} | null = null;

function getPreviewWorldMapData() {
  if (cachedPreviewMapData) return cachedPreviewMapData;
  const topo = worldAtlas as unknown as Topology<{ countries: GeometryCollection<{ name?: string }> }>;
  const fc = feature(topo, topo.objects.countries) as FeatureCollection<Geometry, { name?: string }>;
  const projection = geoNaturalEarth1().fitExtent(
    [
      [6, 8],
      [PREVIEW_MAP_W - 6, PREVIEW_MAP_H - 8],
    ],
    fc
  );
  const pathGen = geoPath(projection);
  const paths = fc.features
    .filter((f) => String(f.id ?? '') !== '010')
    .map((f, idx) => {
      const numId = String(f.id ?? '').padStart(3, '0');
      const alpha2 = PREVIEW_ISO_NUM_TO_ALPHA2[numId] || '';
      return {
        key: `${numId}_${idx}`,
        alpha2,
        name: f.properties?.name || alpha2 || numId,
        d: pathGen(f) || '',
      };
    });
  const pins: Record<string, [number, number]> = {};
  for (const [code, coords] of Object.entries(PREVIEW_COUNTRY_LONLAT)) {
    const projected = projection(coords);
    if (projected) pins[code] = [projected[0], projected[1]];
  }
  cachedPreviewMapData = { paths, pins };
  return cachedPreviewMapData;
}

function AnalyticsInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [rightTab, setRightTab] = useState<'live' | 'countries' | 'links'>('live');
  const [manualCountry, setManualCountry] = useState<string | null>(null);
  const autoTick = useCycleIndex(5, 2800, inView && !hovered);

  const mapData = useMemo(() => getPreviewWorldMapData(), []);

  const countriesData = useMemo(
    () => [
      {
        code: 'FR',
        name: isFr ? 'France' : 'France',
        visits: 6224,
        impressions: 29140,
        share: 42,
        liveNow: 16,
        topPage: '/boutique',
      },
      {
        code: 'BJ',
        name: isFr ? 'Bénin' : 'Benin',
        visits: 3556,
        impressions: 16650,
        share: 24,
        liveNow: 9,
        topPage: '/nouvelle-collection',
      },
      {
        code: 'CI',
        name: isFr ? "Côte d'Ivoire" : 'Ivory Coast',
        visits: 2372,
        impressions: 11100,
        share: 16,
        liveNow: 6,
        topPage: '/sur-mesure',
      },
      {
        code: 'CA',
        name: 'Canada',
        visits: 1630,
        impressions: 7630,
        share: 11,
        liveNow: 4,
        topPage: '/tarifs',
      },
      {
        code: 'BE',
        name: isFr ? 'Belgique' : 'Belgium',
        visits: 1038,
        impressions: 4880,
        share: 7,
        liveNow: 3,
        topPage: '/contact',
      },
    ],
    [isFr]
  );

  const activeCountryCode = manualCountry ?? countriesData[autoTick % countriesData.length].code;
  const activeCountry = countriesData.find((c) => c.code === activeCountryCode) || countriesData[0];

  const visitsTotal = useAnimatedCounter(14820 + autoTick * 3, hasEntered, 900);
  const impressionsTotal = useAnimatedCounter(69400 + autoTick * 14, hasEntered, 950);
  const liveVisitors = 36 + (autoTick % 5);
  const keyActions = useAnimatedCounter(284 + Math.floor(autoTick / 2), hasEntered, 850);

  const liveStream = [
    {
      country: 'FR',
      page: '/boutique',
      source: 'Google',
      device: 'mobile',
      ago: isFr ? 'il y a 3s' : '3s ago',
    },
    {
      country: 'BJ',
      page: '/nouvelle-collection',
      source: 'Instagram',
      device: 'mobile',
      ago: isFr ? 'il y a 9s' : '9s ago',
    },
    {
      country: 'CI',
      page: '/contact',
      source: 'WhatsApp',
      device: 'mobile',
      ago: isFr ? 'il y a 18s' : '18s ago',
    },
    {
      country: 'CA',
      page: '/tarifs',
      source: 'Bing',
      device: 'desktop',
      ago: isFr ? 'il y a 26s' : '26s ago',
    },
    {
      country: 'BE',
      page: '/livraison',
      source: isFr ? 'Direct' : 'Direct',
      device: 'desktop',
      ago: isFr ? 'il y a 41s' : '41s ago',
    },
  ];
  const rotatedStream = liveStream.map((_, idx) => liveStream[(idx + autoTick) % liveStream.length]);

  const trackedLinks = [
    { source: isFr ? 'Lien bio Instagram' : 'Instagram bio', clicks: '4 218', conv: '112' },
    { source: isFr ? 'Bouton WhatsApp site' : 'WhatsApp button', clicks: '2 894', conv: '96' },
    { source: isFr ? 'QR code boutique' : 'Store QR code', clicks: '1 640', conv: '49' },
    { source: isFr ? 'Newsletter mensuelle' : 'Newsletter', clicks: '1 125', conv: '27' },
  ];

  const countryFill = (alpha2: string) => {
    const c = countriesData.find((item) => item.code === alpha2);
    if (!c) return undefined;
    if (alpha2 === activeCountryCode) return '#0F766E';
    if (c.share >= 20) return '#14B8A6';
    if (c.share >= 12) return '#2DD4BF';
    return '#5EEAD4';
  };

  return (
    <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 gseo-live-fade-in">
      {/* Top 4 Real Analytics + Impressions + Live KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-2.5 py-1.5">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Trafic réel' : 'Real traffic'}</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-950 dark:text-white">
              {visitsTotal.toLocaleString('fr-FR')}
            </span>
            <span className="font-mono text-[9px] font-semibold text-emerald-700 dark:text-emerald-400">+31%</span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-2.5 py-1.5">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Impressions' : 'Impressions'}</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-indigo-700 dark:text-indigo-400">
              {impressionsTotal.toLocaleString('fr-FR')}
            </span>
            <span className="font-mono text-[9px] font-semibold text-emerald-700 dark:text-emerald-400">+24%</span>
          </div>
        </div>

        <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 px-2.5 py-1.5">
          <p className="text-emerald-800 dark:text-emerald-300 flex items-center gap-1 truncate font-medium">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
            <span>{isFr ? 'Trafic en live' : 'Live traffic'}</span>
          </p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-300">
              {liveVisitors}
            </span>
            <span className="text-[9px] text-emerald-700/80 dark:text-emerald-400 truncate">
              {isFr ? 'actifs' : 'online'}
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-2.5 py-1.5">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Actions clés' : 'Key actions'}</p>
          <div className="flex items-baseline gap-1 mt-0.5">
            <span className="font-mono tabular-nums text-sm sm:text-base font-bold text-teal-700 dark:text-teal-400">
              {keyActions}
            </span>
            <span className="font-mono text-[9px] font-semibold text-teal-600 dark:text-teal-400">+42%</span>
          </div>
        </div>
      </div>

      {/* Main Analytics Stage: World Map + Live Traffic & Countries */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 flex-1 min-h-0">
        {/* Interactive Vector World Map with Countries */}
        <div className="sm:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 flex flex-col justify-between gap-1.5 min-h-0">
          <div className="flex items-center justify-between gap-2 text-[9.5px]">
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1 truncate">
              <Globe className="w-3 h-3 text-teal-600 shrink-0" />
              <span>{isFr ? 'Carte du monde · Pays actifs' : 'World map · Active countries'}</span>
            </span>
            <span className="font-mono text-[9px] font-semibold text-teal-700 dark:text-teal-400 whitespace-nowrap shrink-0">
              {activeCountry.name} ({activeCountry.share}%)
            </span>
          </div>

          <div className="relative flex-1 min-h-[118px] rounded-md bg-slate-50/90 dark:bg-slate-950/70 border border-slate-100 dark:border-slate-800/80 overflow-hidden flex items-center justify-center">
            <svg
              viewBox={`0 0 ${PREVIEW_MAP_W} ${PREVIEW_MAP_H}`}
              className="w-full h-full max-h-[145px]"
              role="img"
              aria-label={isFr ? 'Carte mondiale du trafic et des pays actifs' : 'World traffic map by country'}
            >
              {mapData.paths.map((c) => {
                const fill = countryFill(c.alpha2);
                const isSelected = Boolean(c.alpha2 && c.alpha2 === activeCountryCode);
                return (
                  <path
                    key={c.key}
                    d={c.d}
                    fill={fill || undefined}
                    onClick={() => c.alpha2 && PREVIEW_COUNTRY_LONLAT[c.alpha2] && setManualCountry(c.alpha2)}
                    className={`${
                      fill ? 'cursor-pointer transition-colors duration-200 hover:opacity-85' : 'fill-slate-200 dark:fill-slate-800'
                    } ${isSelected ? 'stroke-slate-950 dark:stroke-white stroke-[1.1]' : 'stroke-white dark:stroke-slate-950 stroke-[0.4]'}`}
                  >
                    <title>{c.name}</title>
                  </path>
                );
              })}

              {countriesData.map((c) => {
                const pt = mapData.pins[c.code];
                if (!pt) return null;
                const isSel = c.code === activeCountryCode;
                return (
                  <g
                    key={`pin-${c.code}`}
                    onClick={() => setManualCountry(c.code)}
                    className="cursor-pointer"
                  >
                    {isSel && (
                      <circle cx={pt[0]} cy={pt[1]} r={9} fill="#14B8A6" opacity="0.28" className="gseo-live-node-pulse" />
                    )}
                    <circle
                      cx={pt[0]}
                      cy={pt[1]}
                      r={isSel ? 4.2 : 2.8}
                      fill={isSel ? '#0F766E' : '#10B981'}
                      stroke="#ffffff"
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}
            </svg>

            <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 flex items-center justify-between gap-2 px-2 py-1 rounded bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-700/70 text-[9px] backdrop-blur-xs">
              <span className="font-semibold text-slate-900 dark:text-white truncate">
                {activeCountry.code} · {activeCountry.name}
              </span>
              <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                {activeCountry.visits.toLocaleString('fr-FR')} {isFr ? 'vis.' : 'vis'} · {activeCountry.impressions.toLocaleString('fr-FR')} imp.
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 text-[9px]">
            {countriesData.map((c) => {
              const sel = c.code === activeCountryCode;
              return (
                <button
                  key={c.code}
                  type="button"
                  onClick={() => setManualCountry(c.code)}
                  className={`px-1.5 py-0.5 rounded font-mono font-semibold transition-colors ${
                    sel
                      ? 'bg-teal-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/40'
                  }`}
                >
                  {c.code} {c.share}%
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Panel: Live Traffic Feed / Countries / Tracked Links */}
        <div className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex flex-col min-h-0">
          <div className="px-2 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-1 text-[9px]">
            <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1 truncate">
              <Activity className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>
                {rightTab === 'live'
                  ? isFr ? 'En direct' : 'Live feed'
                  : rightTab === 'countries'
                    ? isFr ? 'Top pays' : 'Countries'
                    : isFr ? 'Liens clés' : 'Top links'}
              </span>
            </span>
            <div className="inline-flex rounded-md bg-slate-100 dark:bg-slate-900 p-0.5 shrink-0">
              {([
                ['live', 'Live'],
                ['countries', isFr ? 'Pays' : 'Geo'],
                ['links', isFr ? 'Liens' : 'Links'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setRightTab(key)}
                  className={`px-1.5 py-0.5 rounded font-semibold transition-colors ${
                    rightTab === key
                      ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {rightTab === 'live' ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
              {rotatedStream.slice(0, 4).map((ev, idx) => (
                <div
                  key={`${ev.country}-${ev.page}-${idx}`}
                  className={`px-2 py-1.5 flex items-center justify-between gap-1.5 text-[9.5px] ${
                    idx === 0 ? 'bg-emerald-50/60 dark:bg-emerald-950/20 gseo-live-fade-in' : ''
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-1.5">
                    <span className="font-mono font-bold text-[9px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 shrink-0">
                      {ev.country}
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-white truncate">{ev.page}</p>
                      <p className="text-[8.5px] text-slate-500 dark:text-slate-400 truncate">
                        {ev.source} · {ev.device === 'mobile' ? 'Mobile' : 'PC'}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-[8.5px] text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0">
                    {ev.ago}
                  </span>
                </div>
              ))}
            </div>
          ) : rightTab === 'countries' ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
              {countriesData.slice(0, 4).map((c) => {
                const isSel = c.code === activeCountryCode;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => setManualCountry(c.code)}
                    className={`w-full text-left px-2 py-1.5 flex items-center justify-between gap-1.5 text-[9.5px] transition-colors ${
                      isSel ? 'bg-teal-50/70 dark:bg-teal-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                    }`}
                  >
                    <span className="flex items-center gap-1.5 min-w-0">
                      <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                      <span className="font-medium text-slate-900 dark:text-white truncate">{c.name}</span>
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400 shrink-0">
                      {c.visits.toLocaleString('fr-FR')}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
              {trackedLinks.map((lk) => (
                <div key={lk.source} className="px-2 py-1.5 flex items-center justify-between gap-1.5 text-[9.5px]">
                  <span className="font-medium text-slate-900 dark:text-white truncate">{lk.source}</span>
                  <div className="flex items-center gap-1.5 font-mono tabular-nums shrink-0">
                    <span className="text-slate-600 dark:text-slate-300">{lk.clicks}</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">+{lk.conv}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SearchPlusInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [manualTick, setManualTick] = useState<number | null>(null);
  const autoTick = useCycleIndex(4, 3100, inView && !hovered && manualTick === null);
  const tick = manualTick ?? autoTick;

  const googleClicks = useAnimatedCounter(124, hasEntered, 850);
  const bingClicks = useAnimatedCounter(31, hasEntered, 850);
  const yandexClicks = useAnimatedCounter(920, hasEntered, 900);

  const baseRows = [
    {
      query: isFr ? 'robe wax moderne livraison' : 'modern linen dress delivery',
      pos: 6.2,
      engine: 'Google',
      clicks: '1 140',
      tag: isFr ? 'Potentiel Top 3' : 'Top 3 win',
      warn: false,
    },
    {
      query: isFr ? 'atelier couture sur mesure' : 'custom tailoring studio',
      pos: 8.4,
      engine: 'Google · Bing',
      clicks: '782',
      tag: isFr ? 'Titre à ajuster' : 'Title tweak',
      warn: false,
    },
    {
      query: isFr ? 'boutique mode locale' : 'local fashion boutique',
      pos: 11.8,
      engine: 'Google',
      clicks: '435',
      tag: isFr ? '2 pages en conflit' : 'Cannibalized',
      warn: true,
    },
    {
      query: isFr ? 'accessoires artisanaux' : 'handcrafted accessories',
      pos: 4.1,
      engine: 'Bing · Yandex',
      clicks: '318',
      tag: isFr ? 'En hausse' : 'Rising',
      warn: false,
    },
  ];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="flex items-center justify-between gap-2 text-[10px] border-b border-slate-200 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-3 font-medium">
          <span className="text-slate-900 dark:text-white font-semibold flex items-center gap-1">
            <Globe className="w-3 h-3 text-teal-600" />
            Google <span className="font-mono tabular-nums text-slate-500">{(googleClicks / 10).toFixed(1)}k</span>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Bing <span className="font-mono tabular-nums">{(bingClicks / 10).toFixed(1)}k</span>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            Yandex <span className="font-mono tabular-nums">{yandexClicks}</span>
          </span>
        </div>
        <span className="text-teal-700 dark:text-teal-400 font-semibold whitespace-nowrap">
          {isFr ? 'Positions 5–20' : 'Positions 5–20'}
        </span>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex-1 flex flex-col">
        <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 grid grid-cols-12 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="col-span-5">{isFr ? 'Requête' : 'Query'}</span>
          <span className="col-span-2 text-right">{isFr ? 'Pos.' : 'Pos.'}</span>
          <span className="col-span-2 text-right">{isFr ? 'Clics' : 'Clicks'}</span>
          <span className="col-span-3 text-right">{isFr ? 'Diagnostic' : 'Signal'}</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {baseRows.map((r, idx) => {
            const isHighlighted = idx === tick;
            const livePos = isHighlighted && !r.warn ? Math.max(1.2, r.pos - 0.8).toFixed(1) : r.pos.toFixed(1);
            return (
              <button
                key={r.query}
                type="button"
                onClick={() => setManualTick(idx)}
                className={`w-full text-left px-3 py-2 grid grid-cols-12 items-center gap-1.5 text-[10.5px] transition-colors duration-300 ${
                  isHighlighted ? 'bg-teal-50/70 dark:bg-teal-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                }`}
              >
                <div className="col-span-5 min-w-0">
                  <p className="font-medium text-slate-900 dark:text-white truncate">{r.query}</p>
                  <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">{r.engine}</p>
                </div>
                <span
                  className={`col-span-2 text-right font-mono tabular-nums font-semibold transition-colors ${
                    isHighlighted && !r.warn
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  #{livePos}
                </span>
                <span className="col-span-2 text-right font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {r.clicks}
                </span>
                <span
                  className={`col-span-3 text-right font-medium truncate ${
                    r.warn ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isHighlighted && !r.warn ? (isFr ? '↑ Gain actif' : '↑ Climbing') : r.tag}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function KeywordInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [manualIdx, setManualIdx] = useState<number | null>(null);
  const autoIdx = useCycleIndex(4, 3000, inView && !hovered && manualIdx === null);
  const activeIdx = manualIdx ?? autoIdx;

  const oppCount = useAnimatedCounter(48 + activeIdx, hasEntered, 850);
  const volTotal = useAnimatedCounter(19200 + activeIdx * 150, hasEntered, 900);
  const avgKd = useAnimatedCounter(21, hasEntered, 800);

  const keywords = [
    {
      kw: isFr ? 'robe wax moderne sur mesure' : 'custom modern dress tailoring',
      vol: '2 400',
      kd: 16,
      intent: isFr ? 'Achat · Atelier Kora' : 'Buyer · Kora Studio',
      pct: 92,
      gain: isFr ? '+410 clics/m' : '+410 clicks/mo',
    },
    {
      kw: isFr ? 'atelier couture quartier centre' : 'downtown tailoring studio',
      vol: '3 100',
      kd: 21,
      intent: isFr ? 'Local' : 'Local',
      pct: 84,
      gain: isFr ? '+520 clics/m' : '+520 clicks/mo',
    },
    {
      kw: isFr ? 'création tenue cérémonie rapide' : 'fast ceremony dress making',
      vol: '1 650',
      kd: 14,
      intent: isFr ? 'Devis' : 'Quote',
      pct: 88,
      gain: isFr ? '+290 clics/m' : '+290 clicks/mo',
    },
    {
      kw: isFr ? 'accessoires mode artisanaux locaux' : 'local handcrafted accessories',
      vol: '1 980',
      kd: 24,
      intent: isFr ? 'Catalogue' : 'Catalog',
      pct: 79,
      gain: isFr ? '+340 clics/m' : '+340 clicks/mo',
    },
  ];
  const selectedKw = keywords[activeIdx % keywords.length];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Pépites détectées' : 'Keyword gems'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-indigo-700 dark:text-indigo-400 mt-0.5">
            {oppCount}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Volume captable' : 'Capturable vol.'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-slate-950 dark:text-white mt-0.5">
            {volTotal.toLocaleString('fr-FR')}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Difficulté moy.' : 'Avg. KD'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            KD {avgKd}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex-1 flex flex-col">
        <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 grid grid-cols-12 text-[10px] font-medium text-slate-500">
          <span className="col-span-5">{isFr ? 'Mot-clé cible' : 'Target keyword'}</span>
          <span className="col-span-2 text-right">{isFr ? 'Vol./m' : 'Vol/mo'}</span>
          <span className="col-span-2 text-right">KD</span>
          <span className="col-span-3 text-right">{isFr ? 'Potentiel' : 'Upside'}</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {keywords.map((row, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={row.kw}
                type="button"
                onClick={() => setManualIdx(idx)}
                className={`w-full text-left px-3 py-2 grid grid-cols-12 items-center gap-1.5 text-[10.5px] transition-colors ${
                  isSelected ? 'bg-indigo-50/80 dark:bg-indigo-950/30' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                }`}
              >
                <div className="col-span-5 min-w-0 space-y-1">
                  <p className="font-medium text-slate-900 dark:text-white truncate">{row.kw}</p>
                  <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${isSelected ? 'bg-indigo-600' : 'bg-indigo-400/75'} ${
                        hasEntered ? 'gseo-live-bar-x' : 'scale-x-0'
                      }`}
                      style={{ width: `${row.pct}%` }}
                    />
                  </div>
                </div>
                <span className="col-span-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {row.vol}
                </span>
                <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  {row.kd}
                </span>
                <span className="col-span-3 text-right font-mono tabular-nums font-semibold text-indigo-700 dark:text-indigo-400 truncate">
                  {row.gain}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="rounded-lg border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/70 dark:bg-indigo-950/25 px-3 py-2 flex items-center justify-between gap-2 text-[10px]">
        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
          {isFr ? 'Intention détectée :' : 'Detected intent:'} <strong>{selectedKw.intent}</strong>
        </span>
        <span className="font-mono font-semibold text-indigo-700 dark:text-indigo-300 shrink-0">
          {selectedKw.gain}
        </span>
      </div>
    </div>
  );
}

function CompetitiveInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [manualIdx, setManualIdx] = useState<number | null>(null);
  const autoIdx = useCycleIndex(3, 3200, inView && !hovered && manualIdx === null);
  const activeIdx = manualIdx ?? autoIdx;

  const sharePct = useAnimatedCounter(34 + activeIdx, hasEntered, 850);
  const leadPct = useAnimatedCounter(14 + activeIdx * 2, hasEntered, 850);
  const gapCount = useAnimatedCounter(27, hasEntered, 800);

  const rivals = [
    {
      domain: 'maboutique.example',
      isSelf: true,
      share: 34,
      trend: '+14%',
      note: isFr ? 'Votre site · Progression continue' : 'Your site · Climbing fast',
    },
    {
      domain: 'atelier-rival.example',
      isSelf: false,
      share: 29,
      trend: '-3%',
      note: isFr ? '2 liens cassés détectés' : '2 broken links spotted',
    },
    {
      domain: 'studio-nord.example',
      isSelf: false,
      share: 22,
      trend: '+1%',
      note: isFr ? '14 mots-clés à prendre' : '14 capturable keywords',
    },
  ];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Part de voix' : 'Share of voice'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-amber-700 dark:text-amber-400 mt-0.5">
            {sharePct}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Avance Top 3' : 'Top 3 lead'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            +{leadPct}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {isFr ? 'Mots-clés écart' : 'Gap keywords'}
          </p>
          <p className="font-mono tabular-nums text-base font-bold text-slate-950 dark:text-white mt-0.5">
            {gapCount}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-3 py-2 flex flex-col gap-1">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-semibold text-slate-900 dark:text-white">
            {isFr ? 'Courbe de dépassement (90 j)' : 'Overtake curve (90d)'}
          </span>
          <span className="text-amber-700 dark:text-amber-400 font-medium">
            {isFr ? 'Atelier Kora vs Rival #1' : 'Kora Studio vs Rival #1'}
          </span>
        </div>
        <svg viewBox="0 0 360 54" className="w-full h-11 overflow-visible" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0,46 L60,40 L120,34 L180,26 L240,18 L300,11 L360,6"
            fill="none"
            stroke="#D97706"
            strokeWidth="2.2"
            strokeLinecap="round"
            className={hasEntered ? 'gseo-live-draw' : ''}
          />
          <path
            d="M0,26 L60,27 L120,25 L180,28 L240,27 L300,29 L360,30"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.5"
            strokeDasharray="3 3"
            strokeLinecap="round"
          />
          {hasEntered && (
            <>
              <circle cx="360" cy="6" r="5" fill="#D97706" opacity="0.24" className="gseo-live-node-pulse" />
              <circle cx="360" cy="6" r="2.8" fill="#D97706" stroke="#ffffff" strokeWidth="1.4" />
            </>
          )}
        </svg>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden">
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {rivals.map((r, idx) => {
            const isSelected = idx === activeIdx;
            return (
              <button
                key={r.domain}
                type="button"
                onClick={() => setManualIdx(idx)}
                className={`w-full text-left px-3 py-2 grid grid-cols-12 items-center gap-2 text-[10.5px] transition-colors ${
                  isSelected ? 'bg-amber-50/70 dark:bg-amber-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                }`}
              >
                <div className="col-span-5 min-w-0">
                  <p className="font-semibold text-slate-900 dark:text-white truncate">{r.domain}</p>
                  <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">{r.note}</p>
                </div>
                <div className="col-span-4">
                  <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${r.isSelf ? 'bg-amber-500' : 'bg-slate-400'} ${
                        hasEntered ? 'gseo-live-bar-x' : 'scale-x-0'
                      }`}
                      style={{ width: `${r.share * 2.2}%` }}
                    />
                  </div>
                </div>
                <span
                  className={`col-span-3 text-right font-mono tabular-nums font-semibold ${
                    r.trend.startsWith('+')
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {r.share}% ({r.trend})
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function AuditSummaryInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const tick = useCycleIndex(4, 2600, inView && !hovered);
  const afterScore = useAnimatedCounter(96, hasEntered, 850);

  const checks = [
    { label: isFr ? 'Image principale (hero)' : 'Hero banner image', val: '4.2 Mo → 118 Ko', ok: true },
    { label: isFr ? 'Chargement mobile (LCP)' : 'Mobile LCP speed', val: '4.9 s → 1.5 s', ok: true },
    { label: isFr ? 'Balise H1 & méta unique' : 'Primary H1 & meta', val: isFr ? 'Corrigé' : 'Fixed', ok: true },
    { label: '/collection-2025 & /promo-ete', val: '404 → 301 OK', ok: true },
  ];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Score avant' : 'Before'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">58 / 100</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Score après' : 'After'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {afterScore} / 100
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Piliers vérifiés' : 'Pillars checked'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-slate-950 dark:text-white mt-0.5">7 / 7</p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around relative overflow-hidden">
        {checks.map((c, idx) => (
          <div
            key={c.label}
            className={`px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] transition-colors ${
              idx === tick ? 'bg-teal-50/70 dark:bg-teal-950/25' : ''
            }`}
          >
            <span className="font-medium text-slate-900 dark:text-white truncate">{c.label}</span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              {c.val}
            </span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-teal-200/80 dark:border-teal-900/50 bg-teal-50/70 dark:bg-teal-950/25 px-3 py-2 flex items-center justify-between text-[10px]">
        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
          {isFr ? 'Audit Rayons X · Atelier Kora' : 'X-Ray Audit · Kora Studio'}
        </span>
        <span className="font-semibold text-teal-700 dark:text-teal-300 shrink-0">
          {isFr ? '+38 pts prêts en 1 clic' : '+38 pts ready in 1 click'}
        </span>
      </div>
    </div>
  );
}

function FixInnerCanvas({ lang, inView, hovered }: { lang: Lang; inView: boolean; hovered: boolean }) {
  const isFr = lang === 'fr';
  const activeStep = useCycleIndex(4, 2400, inView && !hovered);
  const beforeLines = isFr
    ? ['title: "Accueil"', 'h1: (absent)', 'hero.png: 4.2 Mo', '/promo-2025 → HTTP 404']
    : ['title: "Home"', 'h1: (missing)', 'hero.png: 4.2 MB', '/promo-2025 → HTTP 404'];
  const afterLines = isFr
    ? ['title: "Atelier Kora — Mode locale"', 'h1: "Créations sur mesure"', 'hero.webp: 118 Ko', '/promo-2025 → 301 /offres']
    : ['title: "Kora Studio — Local craft"', 'h1: "Tailored creations"', 'hero.webp: 118 KB', '/promo-2025 → 301 /offers'];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-semibold text-slate-900 dark:text-white">
          {isFr ? 'Validation avant / après' : 'Before / after review'}
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
          <Undo2 className="w-3 h-3 text-teal-600" />
          <span>{isFr ? 'Sauvegarde prête' : 'Backup ready'}</span>
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
        <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-3 flex flex-col justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-400 mb-1.5">
              {isFr ? 'Avant · version actuelle' : 'Before · current version'}
            </p>
            <div className="space-y-1.5 text-[10px] font-mono text-slate-700 dark:text-slate-300">
              {beforeLines.map((line, i) => (
                <p
                  key={line}
                  className={`truncate px-1.5 py-0.5 rounded transition-colors ${
                    activeStep === i
                      ? 'bg-rose-500/18 text-rose-900 dark:text-rose-200 font-semibold'
                      : i < activeStep
                        ? 'opacity-45 line-through'
                        : ''
                  }`}
                >
                  {line}
                </p>
              ))}
            </div>
          </div>
          <span className="text-[10px] text-rose-700 dark:text-rose-400 font-mono tabular-nums">
            {isFr ? `${4 - activeStep} frein(s) restant(s)` : `${4 - activeStep} blocker(s) left`}
          </span>
        </div>

        <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 flex flex-col justify-between gap-2">
          <div>
            <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
              {isFr ? 'Après · correctif prêt' : 'After · fix ready'}
            </p>
            <div className="space-y-1.5 text-[10px] font-mono text-slate-800 dark:text-slate-200">
              {afterLines.map((line, i) => (
                <p
                  key={line}
                  className={`truncate px-1.5 py-0.5 rounded transition-all flex items-center justify-between gap-1 ${
                    activeStep === i
                      ? 'bg-emerald-500/20 text-emerald-950 dark:text-emerald-100 font-semibold'
                      : i < activeStep
                        ? 'text-emerald-800 dark:text-emerald-300'
                        : 'opacity-55'
                  }`}
                >
                  <span className="truncate">{line}</span>
                  {i <= activeStep && <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                </p>
              ))}
            </div>
          </div>
          <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
            <Check className="w-3 h-3" />
            <span>{isFr ? 'Application en 1 clic' : 'One-click apply'}</span>
          </span>
        </div>
      </div>
    </div>
  );
}

function LocalInnerCanvas({ lang, inView, hasEntered, hovered }: { lang: Lang; inView: boolean; hasEntered: boolean; hovered: boolean }) {
  const isFr = lang === 'fr';
  const activeDir = useCycleIndex(4, 2300, inView && !hovered);
  const visPct = useAnimatedCounter(95, hasEntered, 900);
  const dirs = [
    { name: 'Google Business · Atelier Kora', status: isFr ? 'Aligné' : 'Synced', score: '100%' },
    { name: 'Apple Maps · Atelier Kora', status: isFr ? 'Aligné' : 'Synced', score: '100%' },
    { name: 'Bing Places', status: isFr ? 'Aligné' : 'Synced', score: '96%' },
    { name: isFr ? 'Annuaires locaux (31)' : 'Local directories (31)', status: isFr ? '2 à corriger' : '2 to update', score: '94%' },
  ];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="grid grid-cols-12 gap-2 text-[10px] items-stretch">
        <div className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 flex flex-col justify-center">
          <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Visibilité quartier' : 'Area visibility'}</p>
          <p className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{visPct}%</p>
        </div>
        <div className="col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 flex flex-col justify-center">
          <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Cohérents' : 'Synced'}</p>
          <p className="font-mono tabular-nums text-lg font-bold text-slate-950 dark:text-white mt-0.5">32 / 34</p>
        </div>
        <div className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center p-1 overflow-hidden">
          <svg viewBox="0 0 64 64" className="w-11 h-11" aria-hidden="true">
            <circle cx="32" cy="32" r="24" fill="none" stroke="#1E293B" strokeWidth="1" />
            <circle cx="32" cy="32" r="14" fill="none" stroke="#1E293B" strokeWidth="1" />
            <circle cx="32" cy="32" r="24" fill="none" stroke="#14B8A6" strokeWidth="1.5" className="gseo-live-radar-ring" />
            <g className="gseo-live-radar-spin">
              <line x1="32" y1="32" x2="32" y2="8" stroke="#2DD4BF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
            </g>
            <circle cx="32" cy="32" r="3" fill="#2DD4BF" />
          </svg>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
        {dirs.map((d, idx) => (
          <div
            key={d.name}
            className={`px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] transition-colors ${
              idx === activeDir ? 'bg-teal-50/70 dark:bg-teal-950/25' : ''
            }`}
          >
            <span className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
              <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
              {d.score}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AgencyInnerCanvas({ lang, hasEntered }: { lang: Lang; hasEntered: boolean }) {
  const isFr = lang === 'fr';
  const activeClients = useAnimatedCounter(12, hasEntered, 750);
  const managedSites = useAnimatedCounter(28, hasEntered, 800);
  const avgScore = useAnimatedCounter(86, hasEntered, 850);

  const clients = [
    { name: 'Atelier Kora', meta: isFr ? '3 site(s) · Actif' : '3 site(s) · Active', score: 92 },
    { name: isFr ? 'Boutique Démo' : 'Demo Boutique', meta: isFr ? '2 site(s) · 1 alerte' : '2 site(s) · 1 alert', score: 64 },
    { name: isFr ? 'Clinique Démo' : 'Horizon Clinic', meta: isFr ? '1 site(s) · Conforme' : '1 site(s) · Healthy', score: 94 },
  ];

  return (
    <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400">{isFr ? 'Clients actifs' : 'Active clients'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-amber-700 dark:text-amber-400 mt-0.5">{activeClients}</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400">{isFr ? 'Sites gérés' : 'Managed sites'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-slate-950 dark:text-white mt-0.5">{managedSites}</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5">
          <p className="text-[10px] text-slate-500 dark:text-slate-400">{isFr ? 'Score moyen' : 'Avg. score'}</p>
          <p className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{avgScore}/100</p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
        {clients.map((c) => (
          <div key={c.name} className="px-3 py-2 flex items-center justify-between gap-2 text-[10.5px]">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 dark:text-white truncate">{c.name}</p>
              <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">{c.meta}</p>
            </div>
            <span className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
              {c.score}/100
            </span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/70 dark:bg-amber-950/25 px-3 py-2 flex items-center justify-between text-[10px]">
        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
          {isFr ? 'Portail Marque Blanche · Agence Horizon' : 'White-Label Portal · Horizon Agency'}
        </span>
        <span className="font-semibold text-amber-700 dark:text-amber-300 shrink-0">
          {isFr ? 'PDF & Facturation prêts' : 'PDF & Billing ready'}
        </span>
      </div>
    </div>
  );
}

function ComparatorMultiInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const autoTick = useCycleIndex(4, 2800, inView && !hovered && selectedIdx === null);
  const activeIdx = selectedIdx ?? autoTick;

  const genuisCount = useAnimatedCounter(14820 + activeIdx * 4, hasEntered, 850);
  const ga4Count = useAnimatedCounter(10164 + activeIdx * 2, hasEntered, 850);
  const gscTotal = useAnimatedCounter(16420 + activeIdx * 6, hasEntered, 900);

  const sources = [
    {
      name: isFr ? 'Mesure directe Genuis' : 'Genuis Cookie-Free',
      tag: isFr ? 'Sans cookie' : 'Observed',
      val: '14 820',
      delta: '+45.8% vs GA4',
      tone: 'text-teal-700 dark:text-teal-400',
    },
    {
      name: 'Google Search Console',
      tag: 'gsc_api',
      val: '12 400 clics',
      delta: '169 000 imp.',
      tone: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      name: 'Bing Webmaster Tools',
      tag: 'bing_api',
      val: '3 100 clics',
      delta: '+19% / 30j',
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      name: 'Yandex Webmaster',
      tag: 'yandex_api',
      val: '920 clics',
      delta: '+14% / 30j',
      tone: 'text-amber-700 dark:text-amber-400',
    },
  ];

  return (
    <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">Genuis Direct</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-teal-700 dark:text-teal-400 mt-0.5">
            {genuisCount.toLocaleString('fr-FR')}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">GA4 ({isFr ? 'tronqué' : 'capped'})</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-600 dark:text-slate-300 mt-0.5">
            {ga4Count.toLocaleString('fr-FR')}
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-2">
          <p className="text-emerald-800 dark:text-emerald-300 truncate">{isFr ? 'GSC + Bing + YX' : 'GSC + Bing + YX'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {gscTotal.toLocaleString('fr-FR')}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 flex flex-col gap-1">
        <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-teal-700 dark:text-teal-400">
            — {isFr ? 'Genuis Direct (+45,8% récupérés)' : 'Genuis Direct (+45.8% recovered)'}
          </span>
          <span>--- Google Analytics 4</span>
        </div>
        <svg viewBox="0 0 360 54" className="w-full h-11 overflow-visible" preserveAspectRatio="none" aria-hidden="true">
          <path
            d="M0,44 L45,38 L90,34 L135,29 L180,23 L225,18 L270,14 L315,10 L360,6"
            fill="none"
            stroke="#0D9488"
            strokeWidth="2.3"
            strokeLinecap="round"
            className={hasEntered ? 'gseo-live-draw' : ''}
          />
          <path
            d="M0,49 L45,46 L90,43 L135,40 L180,36 L225,33 L270,30 L315,28 L360,25"
            fill="none"
            stroke="#94A3B8"
            strokeWidth="1.8"
            strokeDasharray="4 3"
            strokeLinecap="round"
            className={hasEntered ? 'gseo-live-draw-delay' : ''}
          />
          {hasEntered && (
            <g className="gseo-live-fade-in">
              <line x1="354" y1="6" x2="354" y2="25" stroke="#10B981" strokeWidth="1.5" strokeDasharray="2 2" />
              <circle cx="354" cy="6" r="2.8" fill="#0D9488" />
              <circle cx="354" cy="25" r="2.2" fill="#94A3B8" />
            </g>
          )}
        </svg>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
        {sources.map((s, idx) => (
          <button
            key={s.name}
            type="button"
            onClick={() => setSelectedIdx(idx)}
            className={`w-full text-left px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] transition-colors ${
              idx === activeIdx ? 'bg-teal-50/70 dark:bg-teal-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
            }`}
          >
            <div className="min-w-0 flex items-center gap-1.5">
              <span className="font-semibold text-slate-900 dark:text-white truncate">{s.name}</span>
              <span className="hidden sm:inline font-mono text-[8.5px] px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                {s.tag}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
              <span className="text-slate-700 dark:text-slate-300 font-semibold">{s.val}</span>
              <span className={`text-[9px] font-semibold ${s.tone}`}>{s.delta}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

function SeoGeoSuiteInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const autoTick = useCycleIndex(4, 2800, inView && !hovered && selectedIdx === null);
  const activeIdx = selectedIdx ?? autoTick;

  const geoScore = useAnimatedCounter(83, hasEntered, 850);
  const indexedCount = useAnimatedCounter(118, hasEntered, 850);

  const items = [
    {
      engine: 'Gemini',
      query: isFr ? '« meilleur atelier couture locale »' : '“best local tailoring studio”',
      badge: isFr ? 'Cité #1' : 'Cited #1',
      status: isFr ? '200 OK · Indexé' : '200 OK · Indexed',
      tone: 'text-indigo-700 dark:text-indigo-400',
    },
    {
      engine: 'ChatGPT',
      query: isFr ? '« boutique robe wax sur mesure »' : '“custom wax fashion boutique”',
      badge: isFr ? 'Cité · Lien direct' : 'Cited · Direct URL',
      status: isFr ? 'Proof-of-Index OK' : 'Proof-of-Index OK',
      tone: 'text-emerald-700 dark:text-emerald-400',
    },
    {
      engine: 'Perplexity',
      query: isFr ? '« retouches express centre-ville »' : '“express tailoring downtown”',
      badge: isFr ? 'Source #2' : 'Source #2',
      status: 'Schema FAQ ✓',
      tone: 'text-teal-700 dark:text-teal-400',
    },
    {
      engine: 'Diff-Guard',
      query: isFr ? 'Protection balises & rollback auto' : 'Tag guard & snapshot rollback',
      badge: isFr ? 'Snapshot #42' : 'Snapshot #42',
      status: isFr ? '0 régression' : '0 regression',
      tone: 'text-amber-700 dark:text-amber-400',
    },
  ];

  return (
    <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 gseo-live-fade-in">
      <div className="grid grid-cols-4 gap-1.5 text-[10px]">
        <div className="rounded-lg border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-2">
          <p className="text-indigo-800 dark:text-indigo-300 truncate">{isFr ? 'Citations IA' : 'AI Citations'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
            {geoScore}%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">Gemini · GPT</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-950 dark:text-white mt-0.5">
            88 / 82%
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">Proof-of-Index</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {indexedCount}/124
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">Diff-Guard</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-teal-700 dark:text-teal-400 mt-0.5">
            {isFr ? 'Actif' : 'Active'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex-1 flex flex-col">
        <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
          <span>{isFr ? 'Télémétrie GEO · Indexation & Snapshots' : 'GEO Telemetry · Index & Snapshots'}</span>
          <span className="text-indigo-700 dark:text-indigo-400">llms.txt ✓</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {items.map((row, idx) => (
            <button
              key={row.engine}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] transition-colors ${
                idx === activeIdx ? 'bg-indigo-50/70 dark:bg-indigo-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <div className="min-w-0">
                <p className="font-semibold text-slate-900 dark:text-white truncate">
                  <span className={`${row.tone} mr-1.5`}>{row.engine}</span>
                  <span className="font-normal text-slate-600 dark:text-slate-300">{row.query}</span>
                </p>
                <p className="text-[8.5px] text-slate-500 dark:text-slate-400">{row.status}</p>
              </div>
              <span className={`font-mono font-semibold text-[9.5px] whitespace-nowrap shrink-0 ${row.tone}`}>
                {row.badge}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function CompetitorSitesInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const autoTick = useCycleIndex(4, 2900, inView && !hovered && selectedIdx === null);
  const activeIdx = selectedIdx ?? autoTick;

  const trackedTotal = useAnimatedCounter(6, hasEntered, 750);
  const gapTotal = useAnimatedCounter(148 + activeIdx, hasEntered, 850);

  const rivals = [
    {
      domain: 'maison-solis.example',
      gda: 78,
      gap: 54,
      threat: isFr ? 'Élevée' : 'High',
      threatCls: 'text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40',
      kw: isFr ? 'robe wax chic, atelier couture' : 'custom dress, local tailor',
    },
    {
      domain: 'boutique-azur.example',
      gda: 69,
      gap: 41,
      threat: isFr ? 'Élevée' : 'High',
      threatCls: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      kw: isFr ? 'mode artisanale livraison' : 'artisan fashion delivery',
    },
    {
      domain: 'studio-kente.example',
      gda: 61,
      gap: 32,
      threat: isFr ? 'Modérée' : 'Medium',
      threatCls: 'text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40',
      kw: isFr ? 'tenue cérémonie sur mesure' : 'tailored ceremony wear',
    },
    {
      domain: 'atelier-nord.example',
      gda: 52,
      gap: 21,
      threat: isFr ? 'Faible' : 'Low',
      threatCls: 'text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40',
      kw: isFr ? 'retouches rapides quartier' : 'fast local alterations',
    },
  ];
  const activeRival = rivals[activeIdx % rivals.length];

  return (
    <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 gseo-live-fade-in">
      <div className="grid grid-cols-3 gap-2 text-[10px]">
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Sites suivis' : 'Tracked sites'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-950 dark:text-white mt-0.5">
            {trackedTotal}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Notre GDA vs moy.' : 'Our GDA vs avg'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            84 / 65
          </p>
        </div>
        <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/50 dark:bg-amber-950/20 p-2">
          <p className="text-amber-800 dark:text-amber-300 truncate">{isFr ? 'Écart mots-clés' : 'Keyword gap'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-amber-700 dark:text-amber-400 mt-0.5">
            +{gapTotal}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex-1 flex flex-col">
        <div className="px-2.5 py-1.5 border-b border-slate-100 dark:border-slate-800 grid grid-cols-12 text-[9.5px] font-semibold text-slate-500 dark:text-slate-400">
          <span className="col-span-5">{isFr ? 'Domaine concurrent' : 'Competitor'}</span>
          <span className="col-span-2 text-right">GDA</span>
          <span className="col-span-2 text-right">{isFr ? 'Écart' : 'Gap'}</span>
          <span className="col-span-3 text-right">{isFr ? 'Menace' : 'Threat'}</span>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {rivals.map((r, idx) => (
            <button
              key={r.domain}
              type="button"
              onClick={() => setSelectedIdx(idx)}
              className={`w-full text-left px-2.5 py-1.5 grid grid-cols-12 items-center gap-1 text-[10px] transition-colors ${
                idx === activeIdx ? 'bg-amber-50/70 dark:bg-amber-950/25' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <span className="col-span-5 font-semibold text-slate-900 dark:text-white truncate">{r.domain}</span>
              <span className="col-span-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">{r.gda}</span>
              <span className="col-span-2 text-right font-mono tabular-nums font-semibold text-amber-700 dark:text-amber-400">
                +{r.gap}
              </span>
              <span className="col-span-3 flex justify-end">
                <span className={`px-1.5 py-0.5 rounded text-[8.5px] font-semibold ${r.threatCls}`}>{r.threat}</span>
              </span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-amber-200/80 dark:border-amber-900/50 bg-amber-50/60 dark:bg-amber-950/25 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[9.5px]">
        <span className="text-slate-700 dark:text-slate-300 truncate">
          <b className="text-slate-900 dark:text-white">{activeRival.domain}</b> · {activeRival.kw}
        </span>
        <span className="font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap shrink-0">
          {isFr ? 'Capture 1 clic' : '1-click target'}
        </span>
      </div>
    </div>
  );
}

function WordPressConnectorInnerCanvas({
  lang,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  const isFr = lang === 'fr';
  const tick = useCycleIndex(4, 2500, inView && !hovered);
  const syncedPages = useAnimatedCounter(124, hasEntered, 850);
  const avgWpScore = useAnimatedCounter(92, hasEntered, 850);

  const modules = [
    {
      name: 'Schema Graph JSON-LD & Breadcrumbs',
      meta: isFr ? 'Produits, FAQ & Fiche locale actifs' : 'Products, FAQ & LocalBusiness active',
      state: isFr ? 'Synchronisé' : 'Synced',
    },
    {
      name: 'Sitemaps XML & /llms.txt',
      meta: isFr ? 'Indexation IA & Google/Bing à jour' : 'AI & search engine sitemaps ready',
      state: '100% OK',
    },
    {
      name: isFr ? 'IndexNow & Meta/H1 auto' : 'IndexNow & Auto Meta/H1',
      meta: isFr ? 'Envoi instantané à la publication' : 'Instant ping on publish',
      state: isFr ? 'Temps réel' : 'Real-time',
    },
    {
      name: isFr ? 'Redirections 301 & Anti-Cannibalisation' : '301 Redirects & Anti-Cannibalization',
      meta: isFr ? '3 redirections 404 → 301 appliquées' : '3 404→301 redirects applied',
      state: isFr ? 'Protégé' : 'Protected',
    },
  ];

  return (
    <div className="flex-1 min-w-0 p-2.5 sm:p-3.5 flex flex-col justify-between gap-2 gseo-live-fade-in">
      <div className="grid grid-cols-4 gap-1.5 text-[10px]">
        <div className="rounded-lg border border-indigo-200/80 dark:border-indigo-900/50 bg-indigo-50/50 dark:bg-indigo-950/20 p-2">
          <p className="text-indigo-800 dark:text-indigo-300 truncate">{isFr ? 'Plugin WP' : 'WP Plugin'}</p>
          <p className="font-mono tabular-nums text-sm font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">V1.0 Pro+</p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Pages sync' : 'Synced'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-slate-950 dark:text-white mt-0.5">
            {syncedPages}
          </p>
        </div>
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2">
          <p className="text-slate-500 dark:text-slate-400 truncate">{isFr ? 'Score SEO' : 'SEO Score'}</p>
          <p className="font-mono tabular-nums text-sm sm:text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {avgWpScore}/100
          </p>
        </div>
        <div className="rounded-lg border border-emerald-200/80 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-2">
          <p className="text-emerald-800 dark:text-emerald-300 truncate">{isFr ? 'Liaison sécurisée' : 'Secure Link'}</p>
          <p className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
            {isFr ? 'Connecté' : 'Connected'}
          </p>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
        {modules.map((m, idx) => (
          <div
            key={m.name}
            className={`px-3 py-1.5 flex items-center justify-between gap-2 text-[10px] transition-colors ${
              idx === tick ? 'bg-indigo-50/70 dark:bg-indigo-950/25' : ''
            }`}
          >
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 dark:text-white truncate">{m.name}</p>
              <p className="text-[8.5px] text-slate-500 dark:text-slate-400 truncate">{m.meta}</p>
            </div>
            <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap shrink-0 flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3" />
              <span>{m.state}</span>
            </span>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-3 py-1.5 flex items-center justify-between text-[9.5px]">
        <span className="font-medium text-slate-700 dark:text-slate-300 truncate">
          {isFr ? 'Traceur /t.js & WooCommerce préconfigurés' : 'Preconfigured /t.js & WooCommerce'}
        </span>
        <span className="font-semibold text-indigo-700 dark:text-indigo-400 shrink-0">
          {isFr ? 'Sync auto 1 clic' : '1-click auto sync'}
        </span>
      </div>
    </div>
  );
}

function CockpitSectionRouter({
  lang,
  section,
  inView,
  hasEntered,
  hovered,
}: {
  lang: Lang;
  section: CockpitNavKey;
  inView: boolean;
  hasEntered: boolean;
  hovered: boolean;
}) {
  switch (section) {
    case 'analytics':
      return <AnalyticsInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'search':
      return <SearchPlusInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'comparator':
      return <ComparatorMultiInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'audit':
      return <AuditSummaryInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'keywords':
      return <KeywordInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'seoGeo':
      return <SeoGeoSuiteInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'competitive':
      return <CompetitiveInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'competitors':
      return <CompetitorSitesInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'fix':
      return <FixInnerCanvas lang={lang} inView={inView} hovered={hovered} />;
    case 'wordpress':
      return <WordPressConnectorInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'local':
      return <LocalInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
    case 'agency':
      return <AgencyInnerCanvas lang={lang} hasEntered={hasEntered} />;
    case 'overview':
    default:
      return <OverviewInnerCanvas lang={lang} inView={inView} hasEntered={hasEntered} hovered={hovered} />;
  }
}

/* 1. HERO COCKPIT PREVIEW — Live KPIs, interactive 9-tab sidebar & 4-module spotlight sync */
export function HeroCockpitPreview({
  lang,
  activeModule = 'analytics',
  activeNav,
  onNavChange,
}: {
  lang: Lang;
  activeModule?: SpotlightModuleKey;
  activeNav?: CockpitNavKey | null;
  onNavChange?: (nav: CockpitNavKey) => void;
}) {
  const reduced = usePrefersReducedMotion();
  const { ref, inView, hasEntered } = useInViewport(0.1);
  const [hovered, setHovered] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [internalNav, setInternalNav] = useState<CockpitNavKey | null>(null);

  const currentNav: CockpitNavKey = activeNav ?? internalNav ?? activeModule;
  const meta = getCockpitChromeMeta(currentNav, lang);

  const handleSelectNav = (nav: CockpitNavKey) => {
    setInternalNav(nav);
    onNavChange?.(nav);
  };

  useEffect(() => {
    setInternalNav(null);
  }, [activeModule]);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (reduced || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
    const py = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
    setTilt({ rx: -py * 3.2, ry: px * 3.6 });
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setTilt({ rx: 0, ry: 0 });
      }}
      onMouseMove={handleMouseMove}
      tiltStyle={
        reduced
          ? undefined
          : {
              transform: `perspective(1200px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
            }
      }
    >
      <MiniSidebar lang={lang} active={currentNav} accent={meta.accent} onSelect={handleSelectNav} />
      <CockpitSectionRouter
        key={currentNav}
        lang={lang}
        section={currentNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 2. LINK TRAFFIC TRACKER PREVIEW (ANALYTIQUE) — Interactive sidebar + flowing channel packets */
export function LinkTrafficTrackerPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('analytics');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3. SEARCH CONSOLE+ PREVIEW — Interactive sidebar + live multi-engine progression */
export function SearchConsolePlusPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('search');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3B. GENUIS KEYWORD PREVIEW — Interactive sidebar + opportunity matrix */
export function GenuisKeywordPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('keywords');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3C. COMPETITIVE WATCH PREVIEW — Interactive sidebar + dual overtake curve */
export function CompetitiveWatchPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('competitive');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3D. MULTI-SOURCE COMPARATOR PREVIEW */
export function MultiSourceComparatorPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('comparator');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3E. SEO & GEO SUITE PREVIEW */
export function SeoGeoSuitePreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('seoGeo');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3F. COMPETITOR SITES PREVIEW */
export function CompetitorSitesPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('competitors');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 3G. WORDPRESS CONNECTOR PREVIEW */
export function WordPressConnectorPreview({
  lang,
  onSelectSection,
}: {
  lang: Lang;
  onSelectSection?: (nav: CockpitNavKey) => void;
}) {
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('wordpress');

  const meta = getCockpitChromeMeta(localNav, lang);

  const handleSelect = (nav: CockpitNavKey) => {
    setLocalNav(nav);
    onSelectSection?.(nav);
  };

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={meta.sectionLabel}
      urlLabel={meta.urlLabel}
      accent={meta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={meta.accent} onSelect={handleSelect} />
      <CockpitSectionRouter
        key={localNav}
        lang={lang}
        section={localNav}
        inView={inView}
        hasEntered={hasEntered}
        hovered={hovered}
      />
    </PreviewFrame>
  );
}

/* 4. INTERACTIVE AUDIT X-RAY PREVIEW — Real scanner beam & interactive 9-tab sidebar */
export function AuditXrayPreview({ lang, lens }: { lang: Lang; lens: PreviewXrayLens }) {
  const isFr = lang === 'fr';
  const reduced = usePrefersReducedMotion();
  const { ref, inView, hasEntered } = useInViewport(0.15);
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [compareMode, setCompareMode] = useState<'split' | 'before' | 'after'>('split');
  const [splitPct, setSplitPct] = useState(50);
  const [userInteracted, setUserInteracted] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('audit');

  useEffect(() => {
    setLocalNav('audit');
  }, [lens]);

  // Auto-breathe split curtain gently until the user grabs or clicks a mode
  useEffect(() => {
    if (!inView || hovered || userInteracted || reduced || compareMode !== 'split') return;
    let raf = 0;
    const t0 = performance.now();
    const animate = (now: number) => {
      const elapsed = (now - t0) / 1000;
      const pct = 50 + Math.sin(elapsed * 0.95) * 18;
      setSplitPct(Math.round(pct));
      raf = window.requestAnimationFrame(animate);
    };
    raf = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(raf);
  }, [inView, hovered, userInteracted, reduced, compareMode]);

  const lensData: Record<
    PreviewXrayLens,
    {
      title: string;
      beforeScore: number;
      afterScore: number;
      summary: string;
      checks: Array<{ label: string; value: string; status: 'error' | 'ok' | 'warn' }>;
    }
  > = {
    speed: {
      title: isFr ? 'Vitesse & poids des images' : 'Speed & image weight',
      beforeScore: 58,
      afterScore: 96,
      summary: isFr ? 'Compression WebP prête · Gain 3,4 s' : 'WebP compression ready · 3.4s faster',
      checks: [
        { label: isFr ? 'Image principale (hero)' : 'Hero banner image', value: '4.2 Mo → 118 Ko', status: 'error' },
        { label: isFr ? 'Chargement mobile (LCP)' : 'Mobile load (LCP)', value: '4.9 s → 1.5 s', status: 'warn' },
        { label: isFr ? 'Mise en cache navigateur' : 'Browser caching', value: isFr ? 'Active' : 'Active', status: 'ok' },
      ],
    },
    structure: {
      title: isFr ? 'Titres & structure de page' : 'Headings & page structure',
      beforeScore: 64,
      afterScore: 94,
      summary: isFr ? 'Hiérarchie H1 → H2 rétablie' : 'H1 → H2 hierarchy restored',
      checks: [
        { label: isFr ? 'Balise H1 principale' : 'Primary H1 heading', value: isFr ? 'Absente → Ajoutée' : 'Missing → Added', status: 'error' },
        { label: isFr ? 'Méta-description' : 'Meta description', value: isFr ? 'Dupliquée → Unique' : 'Duplicate → Unique', status: 'warn' },
        { label: isFr ? 'Plan XML / Sitemap' : 'XML Sitemap', value: isFr ? 'Valide' : 'Valid', status: 'ok' },
      ],
    },
    links: {
      title: isFr ? 'Liens cassés & redirections' : 'Broken links & redirects',
      beforeScore: 61,
      afterScore: 95,
      summary: isFr ? '3 redirections 301 prêtes' : '3 safe 301 redirects ready',
      checks: [
        { label: '/collection-2025', value: '404 → 301 /boutique', status: 'error' },
        { label: '/promo-ete', value: '404 → 301 /offres', status: 'error' },
        { label: isFr ? 'Maillage interne accueil' : 'Homepage internal links', value: isFr ? '18 valides' : '18 valid', status: 'ok' },
      ],
    },
    schema: {
      title: isFr ? 'Données structurées & FAQ' : 'Rich snippets & FAQ schema',
      beforeScore: 69,
      afterScore: 97,
      summary: isFr ? 'Schéma Product & FAQ généré' : 'Product & FAQ schema generated',
      checks: [
        { label: isFr ? 'Étoiles & avis Google' : 'Google star ratings', value: isFr ? 'Prêt à activer' : 'Ready to enable', status: 'warn' },
        { label: isFr ? 'Bloc FAQ enrichi' : 'Rich FAQ block', value: isFr ? '4 Q/R ajoutées' : '4 Q&As added', status: 'error' },
        { label: isFr ? 'Fiche organisation' : 'Organization schema', value: isFr ? 'Valide' : 'Valid', status: 'ok' },
      ],
    },
    mobile: {
      title: isFr ? 'Confort & lisibilité mobile' : 'Mobile usability & tap targets',
      beforeScore: 66,
      afterScore: 96,
      summary: isFr ? 'Boutons & texte ajustés sur 390 px' : 'Buttons & text tuned for 390px',
      checks: [
        { label: isFr ? 'Zone tactile des boutons' : 'Button tap target size', value: '30 px → 44 px', status: 'warn' },
        { label: isFr ? 'Débordement horizontal' : 'Horizontal overflow', value: isFr ? 'Aucun' : 'None', status: 'ok' },
        { label: isFr ? 'Contraste des liens' : 'Link text contrast', value: '3.2:1 → 5.4:1', status: 'error' },
      ],
    },
  };

  const current = lensData[lens];
  const beforeAnim = useAnimatedCounter(current.beforeScore, hasEntered, 550);
  const afterAnim = useAnimatedCounter(current.afterScore, hasEntered, 650);
  const effectiveBeforeClip =
    compareMode === 'before' ? 100 : compareMode === 'after' ? 0 : splitPct;

  const renderPageMock = (side: 'before' | 'after') => {
    const isBefore = side === 'before';
    const isMobile = device === 'mobile';

    if (lens === 'schema') {
      return (
        <div
          className={`w-full h-full flex flex-col justify-center p-3 sm:p-4 ${
            isBefore ? 'bg-slate-100 dark:bg-slate-900' : 'bg-white dark:bg-[#0F1623]'
          }`}
        >
          <div
            className={`rounded-xl border p-3 space-y-2 ${
              isBefore
                ? 'border-rose-300/80 dark:border-rose-900/70 bg-white/80 dark:bg-slate-950/60'
                : 'border-emerald-300/90 dark:border-emerald-800 bg-white dark:bg-[#111929] shadow-sm'
            }`}
          >
            <div className="flex items-start gap-2.5">
              <img
                src={localBoutiqueImg}
                alt={isFr ? 'Atelier Kora — Aperçu résultat' : 'Kora Studio — Result preview'}
                referrerPolicy="no-referrer"
                className={`w-14 h-14 rounded-lg object-cover object-top shrink-0 ${
                  isBefore ? 'opacity-50 grayscale' : ''
                }`}
              />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">
                  maboutique.example › boutique
                </p>
                <p
                  className={`font-semibold text-xs leading-snug truncate ${
                    isBefore ? 'text-slate-600 dark:text-slate-400' : 'text-indigo-700 dark:text-indigo-400'
                  }`}
                >
                  {isFr ? 'Atelier Kora — Boutique locale & sur mesure' : 'Kora Studio — Local tailored fashion'}
                </p>
                {isBefore ? (
                  <p className="text-[9.5px] font-medium text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3 h-3 shrink-0" />
                    <span className="truncate">{isFr ? 'Aucun avis ni FAQ affichés' : 'No stars or FAQ shown'}</span>
                  </p>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5 text-[9.5px]">
                    <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold">
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                      <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                    </span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300 font-semibold">
                      4.9 (128)
                    </span>
                    <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                      · {isFr ? 'En stock' : 'In stock'}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {isBefore ? (
              <div className="space-y-1.5 pt-1">
                <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 w-11/12" />
                <div className="h-2 rounded bg-slate-200 dark:bg-slate-800 w-2/3" />
              </div>
            ) : (
              <div className="pt-1.5 border-t border-slate-100 dark:border-slate-800 space-y-1 text-[9.5px] text-slate-600 dark:text-slate-300">
                <p className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {isFr ? 'Livraison rapide sous 24h ?' : 'Fast 24h local delivery?'}
                  </span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold shrink-0">FAQ ✓</span>
                </p>
                <p className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium">
                    {isFr ? 'Retouches gratuites en boutique ?' : 'Free in-store alterations?'}
                  </span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </p>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="relative w-full h-full overflow-hidden bg-slate-900">
        <img
          src={localBoutiqueImg}
          alt={
            isFr
              ? 'Aperçu d’une page boutique avant et après correction'
              : 'Preview of a store page before and after SEO repair'
          }
          referrerPolicy="no-referrer"
          className={`absolute inset-0 w-full h-full object-cover object-[50%_20%] transition-all duration-300 ${
            lens === 'speed' && isBefore
              ? 'blur-[5px] scale-[1.03] saturate-50 brightness-75'
              : lens === 'links' && isBefore
                ? 'saturate-75 brightness-80'
                : ''
          }`}
        />

        {lens === 'speed' && isBefore && (
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'repeating-linear-gradient(180deg, rgba(15,23,42,0.52) 0px, rgba(15,23,42,0.52) 14px, rgba(15,23,42,0.22) 14px, rgba(15,23,42,0.22) 28px)',
            }}
          />
        )}

        <div
          className={`absolute inset-0 ${
            isBefore
              ? 'bg-gradient-to-t from-slate-950/92 via-slate-950/48 to-slate-950/28'
              : 'bg-gradient-to-t from-slate-950/86 via-slate-950/32 to-slate-950/15'
          }`}
        />

        <div className="relative px-3 py-2 flex items-center justify-between gap-2 text-[9px] text-white/90">
          <span className="font-semibold tracking-tight truncate">Atelier Kora</span>
          <span
            className={`px-1.5 py-0.5 rounded font-mono font-semibold whitespace-nowrap shrink-0 ${
              isBefore ? 'bg-rose-600/90 text-white' : 'bg-emerald-600/90 text-white'
            }`}
          >
            {isBefore
              ? lens === 'speed'
                ? '4.2 Mo · 4.9 s'
                : lens === 'structure'
                  ? isFr ? 'H1 absent' : 'No H1'
                  : lens === 'links'
                    ? 'HTTP 404'
                    : isFr ? 'Tactile 30 px' : 'Tap 30px'
              : lens === 'speed'
                ? '118 Ko · 1.5 s'
                : lens === 'structure'
                  ? 'H1 → H2 ✓'
                  : lens === 'links'
                    ? '301 OK'
                    : isFr ? 'Tactile 44 px' : 'Tap 44px'}
          </span>
        </div>

        <div className={`absolute inset-x-0 bottom-0 p-3 flex flex-col justify-end ${isMobile ? 'gap-1.5' : 'gap-2'}`}>
          {lens === 'structure' && isBefore ? (
            <div className="rounded-lg border-2 border-dashed border-rose-400 bg-rose-950/70 px-2.5 py-1.5 max-w-[82%]">
              <p className="text-[9px] font-mono font-bold text-rose-200 uppercase">
                {isFr ? 'Zone H1 manquante' : 'Missing H1 area'}
              </p>
              <p className="text-xs text-slate-300 font-normal">
                {isFr ? 'Accueil — Site' : 'Home — Website'}
              </p>
            </div>
          ) : (
            <div className={lens === 'mobile' && isBefore ? 'max-w-[96%]' : 'max-w-[86%]'}>
              <p
                className={`font-display font-bold text-white leading-tight ${
                  lens === 'mobile' && isBefore
                    ? 'text-[10.5px] opacity-70 tracking-tight'
                    : isMobile
                      ? 'text-sm'
                      : 'text-base sm:text-lg'
                }`}
              >
                {isFr ? 'Créations sur mesure à votre image' : 'Tailored pieces crafted for you'}
              </p>
              {!isBefore && lens === 'structure' && (
                <p className="text-[9.5px] text-emerald-300 font-mono mt-0.5">
                  {'<h1> '}{isFr ? 'Hiérarchie valide · méta unique' : 'Valid hierarchy · unique meta'}
                </p>
              )}
              {isBefore && lens === 'speed' && (
                <p className="text-[9.5px] text-rose-200 mt-0.5">
                  {isFr ? 'Image floue / lourde qui ralentit le mobile' : 'Heavy blurry image delaying mobile load'}
                </p>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {lens === 'links' && isBefore ? (
              <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border-2 border-dashed border-rose-400 bg-rose-950/85 text-rose-200 text-[10px] font-semibold">
                <AlertTriangle className="w-3 h-3 text-rose-400 shrink-0" />
                <span className="line-through">{isFr ? 'Voir les offres' : 'Shop offers'}</span>
                <span className="font-mono text-[9px] text-rose-300">→ 404</span>
              </div>
            ) : (
              <div
                className={`inline-flex items-center gap-1.5 rounded-lg font-semibold transition-all ${
                  lens === 'mobile' && isBefore
                    ? 'px-2 py-0.5 text-[9px] bg-white/30 text-white/75 border-2 border-amber-400 border-dashed'
                    : isBefore
                      ? 'px-3 py-1.5 text-[10px] bg-white/85 text-slate-900'
                      : 'px-3.5 py-2 text-[10.5px] bg-teal-500 text-white shadow-sm'
                }`}
              >
                <span>
                  {lens === 'links'
                    ? isFr ? 'Voir les offres' : 'Shop offers'
                    : isFr ? 'Découvrir la boutique' : 'Explore boutique'}
                </span>
                {!isBefore && lens === 'links' && <span className="font-mono text-[9px] text-teal-100">301 ✓</span>}
                {!isBefore && lens === 'mobile' && <span className="font-mono text-[9px] text-teal-100">44px ✓</span>}
              </div>
            )}

            {lens === 'mobile' && isBefore && (
              <span className="text-[9px] font-semibold text-amber-300">
                {isFr ? 'Bouton trop petit · faible contraste' : 'Tap target too small · low contrast'}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const chromeMeta =
    localNav === 'audit'
      ? {
          sectionLabel: isFr ? 'Audit SEO aux Rayons X' : 'X-Ray SEO Audit',
          urlLabel: 'maboutique.example',
          accent: 'teal' as const,
        }
      : getCockpitChromeMeta(localNav, lang);

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={chromeMeta.sectionLabel}
      urlLabel={chromeMeta.urlLabel}
      accent={chromeMeta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={chromeMeta.accent} onSelect={setLocalNav} />
      {localNav !== 'audit' ? (
        <CockpitSectionRouter
          key={localNav}
          lang={lang}
          section={localNav}
          inView={inView}
          hasEntered={hasEntered}
          hovered={hovered}
        />
      ) : (
      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col gap-2.5 gseo-live-fade-in">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px]">
          <div
            className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-0.5"
            role="group"
            aria-label={isFr ? 'Format d’aperçu' : 'Viewport mode'}
          >
            <button
              type="button"
              onClick={() => setDevice('desktop')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                device === 'desktop'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Monitor className="w-3 h-3 shrink-0" />
              <span>PC</span>
            </button>
            <button
              type="button"
              onClick={() => setDevice('mobile')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-semibold transition-colors ${
                device === 'mobile'
                  ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-950'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Smartphone className="w-3 h-3 shrink-0" />
              <span>Mobile</span>
            </button>
          </div>

          <div
            className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] p-0.5"
            role="group"
            aria-label={isFr ? 'Mode de comparaison' : 'Comparison mode'}
          >
            <button
              type="button"
              onClick={() => {
                setUserInteracted(true);
                setCompareMode('before');
              }}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                compareMode === 'before'
                  ? 'bg-rose-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-rose-600'
              }`}
            >
              {isFr ? 'Avant' : 'Before'}
            </button>
            <button
              type="button"
              onClick={() => {
                setUserInteracted(true);
                setCompareMode('split');
              }}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                compareMode === 'split'
                  ? 'bg-teal-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-teal-600'
              }`}
            >
              {isFr ? 'Comparer' : 'Compare'}
            </button>
            <button
              type="button"
              onClick={() => {
                setUserInteracted(true);
                setCompareMode('after');
              }}
              className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                compareMode === 'after'
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 hover:text-emerald-600'
              }`}
            >
              {isFr ? 'Après' : 'After'}
            </button>
          </div>
        </div>

        {/* Visual Page Proof Stage with animated X-Ray laser sweep */}
        <div
          className={`rounded-xl border border-slate-200 dark:border-slate-800 ${
            device === 'mobile'
              ? 'bg-slate-200/70 dark:bg-slate-900/90 py-3 px-4 flex items-center justify-center'
              : 'bg-slate-900 overflow-hidden'
          }`}
        >
          <div
            className={`relative overflow-hidden select-none ${
              device === 'mobile'
                ? 'w-[228px] h-[258px] rounded-[22px] border-[5px] border-slate-900 dark:border-slate-700 shadow-xl bg-slate-900'
                : 'w-full h-[210px] sm:h-[224px] rounded-xl'
            }`}
          >
            {device === 'mobile' && (
              <div
                className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 w-12 h-1 rounded-full bg-slate-950/60 z-30"
                aria-hidden="true"
              />
            )}

            <div className="absolute inset-0">{renderPageMock('after')}</div>

            {effectiveBeforeClip > 0 && (
              <div
                className="absolute inset-0 z-10"
                style={{ clipPath: `inset(0 ${100 - effectiveBeforeClip}% 0 0)` }}
              >
                {renderPageMock('before')}
              </div>
            )}

            {/* Animated X-Ray horizontal scanner beam */}
            {inView && !userInteracted && compareMode !== 'after' && (
              <div
                className="pointer-events-none absolute inset-x-0 top-0 h-[2px] z-20 bg-gradient-to-r from-transparent via-teal-300 to-transparent shadow-[0_0_14px_2px_rgba(45,212,191,0.75)] gseo-live-sweep-y"
                aria-hidden="true"
              />
            )}

            {compareMode === 'split' && (
              <>
                <div
                  className="pointer-events-none absolute inset-y-0 z-20 w-[2px] bg-white shadow-[0_0_8px_rgba(0,0,0,0.6)]"
                  style={{ left: `${splitPct}%`, transform: 'translateX(-50%)' }}
                >
                  <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white text-slate-900 shadow-lg border border-slate-200 flex items-center justify-center">
                    <MoveHorizontal className="w-3.5 h-3.5" />
                  </div>
                </div>
                <input
                  type="range"
                  min={8}
                  max={92}
                  value={splitPct}
                  onChange={(e) => {
                    setUserInteracted(true);
                    setSplitPct(Number(e.target.value));
                  }}
                  aria-label={
                    isFr
                      ? 'Faire glisser pour comparer avant et après correction'
                      : 'Drag to compare before and after fix'
                  }
                  className="absolute inset-0 z-30 w-full h-full opacity-0 cursor-ew-resize"
                />
              </>
            )}

            {compareMode !== 'after' && (
              <span className="pointer-events-none absolute bottom-1.5 left-1.5 z-20 px-1.5 py-0.5 rounded bg-rose-600/90 text-white text-[8.5px] font-semibold uppercase tracking-wide">
                {isFr ? 'Avant' : 'Before'}
              </span>
            )}
            {compareMode !== 'before' && (
              <span className="pointer-events-none absolute bottom-1.5 right-1.5 z-20 px-1.5 py-0.5 rounded bg-emerald-600/90 text-white text-[8.5px] font-semibold uppercase tracking-wide">
                {isFr ? 'Après' : 'After'}
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#0F1623] px-3 py-2 flex items-center justify-between">
            <div>
              <p className="text-[9.5px] font-medium text-rose-700 dark:text-rose-400">
                {isFr ? 'Avant correction' : 'Before fix'}
              </p>
              <p className="font-mono tabular-nums text-xl font-extrabold text-slate-950 dark:text-white leading-tight">
                {beforeAnim}<span className="text-[10px] font-normal text-slate-400">/100</span>
              </p>
            </div>
            <AlertTriangle className="w-5 h-5 text-rose-500 shrink-0" />
          </div>
          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#0F1623] px-3 py-2 flex items-center justify-between">
            <div>
              <p className="text-[9.5px] font-medium text-emerald-700 dark:text-emerald-400">
                {isFr ? 'Après correction' : 'After fix'}
              </p>
              <p className="font-mono tabular-nums text-xl font-extrabold text-slate-950 dark:text-white leading-tight">
                {afterAnim}<span className="text-[10px] font-normal text-slate-400">/100</span>
              </p>
            </div>
            <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
          </div>
        </div>

        <div key={`xray-checks-${lens}`} className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden gseo-live-fade-in">
          <div className="px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[10.5px]">
            <span className="font-semibold text-slate-900 dark:text-white truncate">{current.title}</span>
            <span className="text-teal-700 dark:text-teal-400 text-[9.5px] font-medium whitespace-nowrap shrink-0">
              {current.summary}
            </span>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {current.checks.map((c) => (
              <div key={c.label} className="px-3 py-1.5 flex items-center justify-between gap-3 text-[10.5px]">
                <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{c.label}</span>
                <span
                  className={`font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 ${
                    c.status === 'error'
                      ? 'text-rose-600 dark:text-rose-400'
                      : c.status === 'warn'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {c.value}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[9.5px] text-slate-500 dark:text-slate-400 px-0.5">
          <span>
            {device === 'mobile'
              ? isFr ? 'Vue Mobile · 390 px' : 'Mobile view · 390px'
              : isFr ? 'Vue PC · 1440 px' : 'Desktop view · 1440px'}
            {compareMode === 'split'
              ? isFr ? ' · Glissez le curseur pour comparer' : ' · Drag slider to compare'
              : ''}
          </span>
          <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
            +{current.afterScore - current.beforeScore} pts
          </span>
        </div>
      </div>
      )}
    </PreviewFrame>
  );
}

/* 5. FIX ENGINE STUDIO PREVIEW — Interactive sidebar + Before → After repair highlight */
export function FixEngineStudioPreview({ lang }: { lang: Lang }) {
  const isFr = lang === 'fr';
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const [localNav, setLocalNav] = useState<CockpitNavKey>('fix');
  const activeStep = useCycleIndex(4, 2400, inView && !hovered);

  const beforeLines = isFr
    ? ['title: "Accueil"', 'h1: (absent)', 'hero.png: 4.2 Mo', '/promo-2025 → HTTP 404']
    : ['title: "Home"', 'h1: (missing)', 'hero.png: 4.2 MB', '/promo-2025 → HTTP 404'];

  const afterLines = isFr
    ? ['title: "Atelier Kora — Mode locale"', 'h1: "Créations sur mesure"', 'hero.webp: 118 Ko', '/promo-2025 → 301 /offres']
    : ['title: "Kora Studio — Local craft"', 'h1: "Tailored creations"', 'hero.webp: 118 KB', '/promo-2025 → 301 /offers'];

  const chromeMeta =
    localNav === 'fix'
      ? {
          sectionLabel: isFr ? 'Studio de Réparation' : 'Fix Engine Studio',
          urlLabel: 'maboutique.example',
          accent: 'teal' as const,
        }
      : getCockpitChromeMeta(localNav, lang);

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={chromeMeta.sectionLabel}
      urlLabel={chromeMeta.urlLabel}
      accent={chromeMeta.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <MiniSidebar lang={lang} active={localNav} accent={chromeMeta.accent} onSelect={setLocalNav} />
      {localNav !== 'fix' ? (
        <CockpitSectionRouter
          key={localNav}
          lang={lang}
          section={localNav}
          inView={inView}
          hasEntered={hasEntered}
          hovered={hovered}
        />
      ) : (
      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-3 gseo-live-fade-in">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-slate-900 dark:text-white">
            {isFr ? 'Validation avant / après' : 'Before / after review'}
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
            <Undo2 className="w-3 h-3 text-teal-600" />
            <span>{isFr ? 'Sauvegarde prête' : 'Backup ready'}</span>
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/20 p-3 flex flex-col justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold text-rose-700 dark:text-rose-400 mb-1.5">
                {isFr ? 'Avant · version actuelle' : 'Before · current version'}
              </p>
              <div className="space-y-1.5 text-[10.5px] font-mono text-slate-700 dark:text-slate-300">
                {beforeLines.map((line, i) => (
                  <p
                    key={line}
                    className={`truncate px-1.5 py-0.5 rounded transition-colors duration-300 ${
                      activeStep === i
                        ? 'bg-rose-500/18 text-rose-900 dark:text-rose-200 font-semibold'
                        : i < activeStep
                          ? 'opacity-45 line-through'
                          : ''
                    }`}
                  >
                    {line}
                  </p>
                ))}
              </div>
            </div>
            <span className="text-[10px] text-rose-700 dark:text-rose-400 font-mono tabular-nums">
              {isFr ? `${4 - activeStep} frein(s) restant(s)` : `${4 - activeStep} blocker(s) left`}
            </span>
          </div>

          <div className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 flex flex-col justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1.5">
                {isFr ? 'Après · correctif prêt' : 'After · fix ready'}
              </p>
              <div className="space-y-1.5 text-[10.5px] font-mono text-slate-800 dark:text-slate-200">
                {afterLines.map((line, i) => (
                  <p
                    key={line}
                    className={`truncate px-1.5 py-0.5 rounded transition-all duration-300 flex items-center justify-between gap-1 ${
                      activeStep === i
                        ? 'bg-emerald-500/20 text-emerald-950 dark:text-emerald-100 font-semibold'
                        : i < activeStep
                          ? 'text-emerald-800 dark:text-emerald-300'
                          : 'opacity-55'
                    }`}
                  >
                    <span className="truncate">{line}</span>
                    {i <= activeStep && <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  </p>
                ))}
              </div>
            </div>
            <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1">
              <Check className="w-3 h-3" />
              <span>{isFr ? 'Application en 1 clic' : 'One-click apply'}</span>
            </span>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] px-3 py-2 flex items-center justify-between text-[10.5px]">
          <span className="text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-teal-600" />
            <span>{isFr ? 'Zéro ligne de code à écrire' : 'Zero code required'}</span>
          </span>
          <span className="font-semibold text-teal-700 dark:text-teal-400">
            {isFr ? 'Retour arrière 1 clic' : '1-click rollback'}
          </span>
        </div>
      </div>
      )}
    </PreviewFrame>
  );
}

/* 6. LOCAL BUSINESS SPOTLIGHT BANNER — Subtle rotating spotlight focus */
export function LocalSpotlightPreview({
  lang,
  activeBusiness,
  onSelectBusiness,
}: {
  lang: Lang;
  activeBusiness?: 'bakery' | 'restaurant' | 'dentist' | 'artisan' | 'boutique';
  onSelectBusiness?: (biz: 'bakery' | 'dentist' | 'boutique') => void;
}) {
  const isFr = lang === 'fr';
  const { ref, inView } = useInViewport(0.15);
  const [hovered, setHovered] = useState(false);
  const autoIdx = useCycleIndex(3, 3800, inView && !hovered);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const [mobileScrollPct, setMobileScrollPct] = useState(0);
  const [mobilePaused, setMobilePaused] = useState(false);
  const resumeRef = useRef<number | null>(null);

  const shops: Array<{
    key: 'bakery' | 'dentist' | 'boutique';
    sectorLabel: string;
    name: string;
    query: string;
    rank: string;
    calls: string;
    directions: string;
    reviews: string;
    photo: string;
    alt: string;
  }> = [
    {
      key: 'bakery',
      sectorLabel: isFr ? 'Boulangerie & Pâtisserie' : 'Bakery & Pastry',
      name: isFr ? 'Boulangerie Étoile' : 'Star Artisan Bakery',
      query: isFr ? '« boulangerie près de moi »' : '“bakery near me”',
      rank: '#1',
      calls: '+68%',
      directions: '+42%',
      reviews: '4.9 / 5',
      photo: localBakeryImg,
      alt: isFr
        ? 'Boulanger artisan servant des clients souriants au comptoir'
        : 'Artisan baker serving smiling customers at the counter',
    },
    {
      key: 'dentist',
      sectorLabel: isFr ? 'Cabinet Dentaire & Santé' : 'Dental & Health Clinic',
      name: isFr ? 'Clinique Dentaire Démo' : 'Horizon Dental Clinic',
      query: isFr ? '« dentiste urgence centre »' : '“dentist open today”',
      rank: '#2',
      calls: '+54%',
      directions: '+37%',
      reviews: '4.8 / 5',
      photo: localClinicImg,
      alt: isFr
        ? 'Médecin accueillant une patiente souriante dans une clinique moderne'
        : 'Doctor welcoming a smiling patient in a bright modern clinic',
    },
    {
      key: 'boutique',
      sectorLabel: isFr ? 'Boutique & Showroom' : 'Retail Shop & Showroom',
      name: isFr ? 'Atelier Kora · Boutique' : 'Kora Studio · Boutique',
      query: isFr ? '« boutique mode locale »' : '“local fashion boutique”',
      rank: '#1',
      calls: '+61%',
      directions: '+49%',
      reviews: '4.9 / 5',
      photo: localBoutiqueImg,
      alt: isFr
        ? 'Propriétaire de boutique présentant un vêtement à une cliente'
        : 'Boutique owner showing a tailored garment to a smiling shopper',
    },
  ];

  const activeShopIdx = (() => {
    if (activeBusiness) {
      const matched = shops.findIndex((s) => s.key === activeBusiness);
      if (matched >= 0) return matched;
    }
    return autoIdx;
  })();

  // Auto-scroll mobile track right-to-left synced with active shop
  useEffect(() => {
    const el = mobileTrackRef.current;
    if (!el || mobilePaused || !inView) return;
    if (el.scrollWidth <= el.clientWidth + 4) return;
    const child = el.children[activeShopIdx] as HTMLElement | undefined;
    if (!child) return;
    const left = Math.max(0, child.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft || '0'));
    el.scrollTo({ left, behavior: 'smooth' });
  }, [activeShopIdx, inView, mobilePaused]);

  useEffect(() => {
    return () => {
      if (resumeRef.current) window.clearTimeout(resumeRef.current);
    };
  }, []);

  const handleMobileScroll = () => {
    const el = mobileTrackRef.current;
    if (!el) return;
    const max = Math.max(1, el.scrollWidth - el.clientWidth);
    setMobileScrollPct(Math.min(100, Math.max(0, (el.scrollLeft / max) * 100)));
  };

  return (
    <div
      ref={ref}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="w-full bg-gradient-to-br from-slate-900 via-[#0F1B2D] to-teal-950 text-white p-4 sm:p-7 flex flex-col justify-between gap-4 sm:gap-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-teal-300">
          {isFr ? 'Aperçu multi-commerces · Illustration' : 'Local business preview · Illustration'}
        </span>
        <span className="text-slate-300 text-[11px] sm:text-xs">
          {isFr ? 'Appels · Itinéraires · Classement rue par rue' : 'Calls · Directions · Block-by-block rankings'}
        </span>
      </div>

      {/* Horizontal auto-scrolling right-to-left strip on mobile, 3-col grid on md+ */}
      <div>
        <div
          ref={mobileTrackRef}
          onScroll={handleMobileScroll}
          onTouchStart={() => {
            setMobilePaused(true);
            if (resumeRef.current) window.clearTimeout(resumeRef.current);
          }}
          onTouchEnd={() => {
            if (resumeRef.current) window.clearTimeout(resumeRef.current);
            resumeRef.current = window.setTimeout(() => setMobilePaused(false), 4500);
          }}
          className="flex overflow-x-auto gseo-snap-x gseo-no-scrollbar scroll-smooth -mx-4 px-4 gap-3.5 md:mx-0 md:px-0 md:overflow-visible md:grid md:grid-cols-3 md:gap-4"
        >
          {shops.map((shop, idx) => {
            const isHighlighted = activeBusiness ? activeBusiness === shop.key : idx === autoIdx;
            return (
              <div
                key={shop.key}
                onClick={() => onSelectBusiness?.(shop.key)}
                className="gseo-snap-start shrink-0 w-[78vw] max-w-[295px] md:w-auto md:max-w-none md:shrink flex flex-col gap-2 cursor-pointer"
              >
                <div
                  className={`group relative h-[215px] sm:h-[250px] md:min-h-[268px] rounded-2xl overflow-hidden border transition-all duration-500 ${
                    isHighlighted
                      ? 'border-teal-300 ring-1 ring-teal-400/60 shadow-lg'
                      : 'border-white/15 hover:border-white/35'
                  }`}
                >
                  <img
                    src={shop.photo}
                    alt={shop.alt}
                    referrerPolicy="no-referrer"
                    className={`absolute inset-0 w-full h-full object-cover object-top transition-transform duration-700 ease-out ${
                      isHighlighted ? 'scale-[1.04]' : 'scale-100 group-hover:scale-[1.03]'
                    }`}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/92 via-slate-950/45 to-slate-950/15" />

                  <div className="relative h-full p-4 flex flex-col justify-between">
                    <div className="flex items-start justify-end">
                      <span
                        className={`font-mono tabular-nums text-base font-extrabold bg-slate-950/65 backdrop-blur-sm border rounded-lg px-2.5 py-1 leading-none transition-colors duration-300 ${
                          isHighlighted
                            ? 'text-teal-300 border-teal-400/60'
                            : 'text-emerald-300 border-white/15'
                        }`}
                      >
                        {shop.rank}
                      </span>
                    </div>

                    <div className="space-y-2.5">
                      <div>
                        <p className="font-display text-base sm:text-lg font-bold text-white leading-tight drop-shadow-sm">
                          {shop.name}
                        </p>
                        <p className="text-[11px] text-slate-200 mt-0.5">{shop.query}</p>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/20 text-[11px]">
                        <div>
                          <p className="text-slate-300 flex items-center gap-1">
                            <PhoneCall className="w-3 h-3 text-teal-300 shrink-0" />
                            <span>{isFr ? 'Appels' : 'Calls'}</span>
                          </p>
                          <p className="font-mono tabular-nums font-bold text-white mt-0.5">{shop.calls}</p>
                        </div>
                        <div>
                          <p className="text-slate-300 flex items-center gap-1">
                            <Navigation className="w-3 h-3 text-teal-300 shrink-0" />
                            <span>{isFr ? 'Trajets' : 'Routes'}</span>
                          </p>
                          <p className="font-mono tabular-nums font-bold text-white mt-0.5">{shop.directions}</p>
                        </div>
                        <div>
                          <p className="text-slate-300">{isFr ? 'Avis' : 'Reviews'}</p>
                          <p className="font-mono tabular-nums font-bold text-amber-300 mt-0.5">{shop.reviews}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Sector name displayed clearly under each image */}
                <p
                  className={`text-center text-xs sm:text-sm font-semibold tracking-tight transition-colors ${
                    isHighlighted ? 'text-teal-300' : 'text-slate-200'
                  }`}
                >
                  {shop.sectorLabel}
                </p>
              </div>
            );
          })}
        </div>

        {/* Animated horizontal scrollbar under images on mobile */}
        <div className="md:hidden mt-3 flex items-center gap-3">
          <div className="relative h-1.5 flex-1 rounded-full bg-white/15 overflow-hidden">
            <div
              style={{
                width: '34%',
                transform: `translate3d(${((mobileScrollPct > 0 ? mobileScrollPct : activeShopIdx * 50) / 100) * 194}%, 0, 0)`,
              }}
              className="absolute inset-y-0 left-0 rounded-full bg-teal-400 transition-transform duration-300"
            />
          </div>
          <span className="font-mono text-[10px] tabular-nums text-teal-200">
            {activeShopIdx + 1}/{shops.length}
          </span>
        </div>
      </div>

      <p className="font-display text-sm sm:text-xl font-bold text-white max-w-2xl leading-snug">
        {isFr
          ? 'Vos voisins vous cherchent sur leur téléphone avant de franchir la porte. Soyez leur premier choix.'
          : 'Your neighbors search on their phone before stepping inside. Be the first result they call.'}
      </p>
    </div>
  );
}

/* 7. LOCAL SEO RADAR & DIRECTORY SYNC PREVIEW — Living concentric radar sweep */
export function LocalSeoRadarPreview({ lang }: { lang: Lang }) {
  const isFr = lang === 'fr';
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const activeDir = useCycleIndex(4, 2300, inView && !hovered);
  const visPct = useAnimatedCounter(95, hasEntered, 900);

  const dirs = [
    { name: 'Google Business', status: isFr ? 'Aligné' : 'Synced', score: '100%' },
    { name: 'Apple Maps', status: isFr ? 'Aligné' : 'Synced', score: '100%' },
    { name: 'Bing Places', status: isFr ? 'Aligné' : 'Synced', score: '96%' },
    { name: isFr ? 'Annuaires locaux (31)' : 'Local directories (31)', status: isFr ? '2 à corriger' : '2 to update', score: '94%' },
  ];

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={isFr ? 'Radar & Annuaires' : 'Radar & Directories'}
      urlLabel="34 / 34"
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5">
        <div className="grid grid-cols-12 gap-2 text-[10px] items-stretch">
          <div className="col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 flex flex-col justify-center">
            <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Visibilité quartier' : 'Area visibility'}</p>
            <p className="font-mono tabular-nums text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">
              {visPct}%
            </p>
          </div>
          <div className="col-span-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 flex flex-col justify-center">
            <p className="text-slate-500 dark:text-slate-400">{isFr ? 'Cohérents' : 'Synced'}</p>
            <p className="font-mono tabular-nums text-lg font-bold text-slate-950 dark:text-white mt-0.5">
              32 / 34
            </p>
          </div>
          {/* Live mini concentric radar */}
          <div className="col-span-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-950 flex items-center justify-center p-1 overflow-hidden">
            <svg viewBox="0 0 64 64" className="w-12 h-12" aria-hidden="true">
              <circle cx="32" cy="32" r="24" fill="none" stroke="#1E293B" strokeWidth="1" />
              <circle cx="32" cy="32" r="14" fill="none" stroke="#1E293B" strokeWidth="1" />
              <circle cx="32" cy="32" r="24" fill="none" stroke="#14B8A6" strokeWidth="1.5" className="gseo-live-radar-ring" />
              <circle cx="32" cy="32" r="24" fill="none" stroke="#14B8A6" strokeWidth="1.5" className="gseo-live-radar-ring" style={{ animationDelay: '1.4s' }} />
              <g className="gseo-live-radar-spin">
                <line x1="32" y1="32" x2="32" y2="8" stroke="#2DD4BF" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />
              </g>
              <circle cx="32" cy="32" r="3" fill="#2DD4BF" />
              <circle cx="44" cy="22" r="2" fill="#34D399" />
              <circle cx="22" cy="40" r="2" fill="#34D399" />
            </svg>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {dirs.map((d, idx) => (
            <div
              key={d.name}
              className={`px-3 py-2 flex items-center justify-between gap-2 text-[11px] transition-colors duration-300 ${
                idx === activeDir ? 'bg-teal-50/70 dark:bg-teal-950/25' : ''
              }`}
            >
              <span className="font-medium text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
                <MapPin className="w-3 h-3 text-teal-600 shrink-0" />
                <span className="truncate">{d.name}</span>
              </span>
              <div className="flex items-center gap-2 shrink-0 text-[10px]">
                <span className="text-slate-500 dark:text-slate-400">{d.status}</span>
                <span className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                  {d.score}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </PreviewFrame>
  );
}

/* 8. AUDIENCE COMPARATOR PREVIEW — Dual curve draw-in, shaded gap & animated delta indicator */
export function AudienceComparatorPreview({ lang }: { lang: Lang }) {
  const isFr = lang === 'fr';
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);

  const genuisCount = useAnimatedCounter(14820, hasEntered, 950);
  const ga4Count = useAnimatedCounter(10164, hasEntered, 950);
  const recovered = useAnimatedCounter(314, hasEntered, 950);

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={isFr ? 'Comparateur GA4' : 'GA4 Comparator'}
      urlLabel={isFr ? '30 derniers jours' : 'Last 30 days'}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-2.5 h-full">
        {/* Top 3 Stat Badges */}
        <div className="grid grid-cols-3 gap-2 text-[10px]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5 shadow-xs">
            <p className="text-slate-500 dark:text-slate-400 font-medium truncate">Genuis Direct</p>
            <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-teal-600 dark:text-teal-400">
              {genuisCount.toLocaleString('fr-FR')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5 shadow-xs">
            <p className="text-slate-500 dark:text-slate-400 font-medium truncate">GA4</p>
            <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-slate-600 dark:text-slate-300">
              {ga4Count.toLocaleString('fr-FR')}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2 sm:p-2.5 shadow-xs">
            <p className="text-slate-500 dark:text-slate-400 font-medium truncate">{isFr ? 'Récupérés' : 'Recovered'}</p>
            <p className="font-mono tabular-nums text-base sm:text-lg font-extrabold text-emerald-600 dark:text-emerald-400">
              +{(recovered / 10).toFixed(1)}%
            </p>
          </div>
        </div>

        {/* Clean Fully Visible Chart Card */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 sm:p-3 flex-1 min-h-[140px] flex flex-col justify-between shadow-xs">
          {/* Legend Strip */}
          <div className="flex items-center justify-between text-[11px] pb-1 border-b border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="w-2.5 h-2.5 rounded-full bg-teal-500 shrink-0 inline-block shadow-xs" />
              <span className="font-semibold text-teal-700 dark:text-teal-400 truncate">
                {isFr ? 'Genuis sans cookie' : 'Genuis (direct)'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <span className="w-3.5 h-0.5 border-b-2 border-dashed border-slate-400 inline-block" />
              <span className="text-slate-500 dark:text-slate-400">
                {isFr ? 'Google Analytics 4' : 'GA4 (loss)'}
              </span>
            </div>
          </div>

          {/* Dual-Curve SVG Graph with Area Fill, Grid Lines and Axis Labels */}
          <div className="relative flex-1 min-h-[90px] w-full pt-1">
            <svg
              viewBox="0 0 360 92"
              className="w-full h-full overflow-visible"
              preserveAspectRatio="none"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="gseo-cmp-genuis-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0D9488" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#0D9488" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Dotted Reference Grid Lines */}
              <line x1="20" y1="18" x2="345" y2="18" stroke="currentColor" strokeDasharray="3 3" strokeWidth="0.8" className="text-slate-200 dark:text-slate-800" />
              <line x1="20" y1="44" x2="345" y2="44" stroke="currentColor" strokeDasharray="3 3" strokeWidth="0.8" className="text-slate-200 dark:text-slate-800" />
              <line x1="20" y1="70" x2="345" y2="70" stroke="currentColor" strokeWidth="1" className="text-slate-200 dark:text-slate-800" />

              {/* Shaded Area Below Genuis Line */}
              <path
                d="M 20,60 Q 100,52 180,36 T 345,16 L 345,70 L 20,70 Z"
                fill="url(#gseo-cmp-genuis-fill)"
                className={hasEntered ? 'gseo-live-fade-in' : 'opacity-0'}
              />

              {/* GA4 Baseline Curve (Dashed Slate) */}
              <path
                d="M 20,65 Q 100,61 180,53 T 345,46"
                fill="none"
                stroke="#94A3B8"
                strokeWidth="2.2"
                strokeDasharray="4 3"
                strokeLinecap="round"
                className={hasEntered ? 'gseo-live-draw-delay' : ''}
              />

              {/* Genuis Curve (Solid Teal) */}
              <path
                d="M 20,60 Q 100,52 180,36 T 345,16"
                fill="none"
                stroke="#0D9488"
                strokeWidth="2.8"
                strokeLinecap="round"
                className={hasEntered ? 'gseo-live-draw' : ''}
              />

              {/* Markers & Delta Connectors at End Point */}
              {hasEntered && (
                <g className="gseo-live-fade-in">
                  {/* Vertical Gap Connector */}
                  <line x1="345" y1="16" x2="345" y2="46" stroke="#10B981" strokeWidth="1.8" strokeDasharray="2 2" />

                  {/* GA4 Tip Circle */}
                  <circle cx="345" cy="46" r="3.5" fill="#94A3B8" />

                  {/* Genuis Tip Circle with glowing halo */}
                  <circle cx="345" cy="16" r="7" fill="#0D9488" opacity="0.25" />
                  <circle cx="345" cy="16" r="4" fill="#0D9488" />
                  <circle cx="345" cy="16" r="1.8" fill="#FFFFFF" />

                  {/* Delta Pill Callout */}
                  <rect x="272" y="24" width="62" height="18" rx="9" fill="#10B981" />
                  <text x="303" y="36.5" textAnchor="middle" fill="#FFFFFF" fontSize="9.5" fontWeight="700" fontFamily="sans-serif">
                    +31.4%
                  </text>
                </g>
              )}

              {/* X-Axis Timeline Labels */}
              <text x="20" y="85" textAnchor="start" fill="currentColor" fontSize="8.5" fontWeight="500" className="text-slate-400 dark:text-slate-500 font-mono">
                {isFr ? 'J-30' : 'D-30'}
              </text>
              <text x="105" y="85" textAnchor="middle" fill="currentColor" fontSize="8.5" fontWeight="500" className="text-slate-400 dark:text-slate-500 font-mono">
                {isFr ? 'J-20' : 'D-20'}
              </text>
              <text x="190" y="85" textAnchor="middle" fill="currentColor" fontSize="8.5" fontWeight="500" className="text-slate-400 dark:text-slate-500 font-mono">
                {isFr ? 'J-10' : 'D-10'}
              </text>
              <text x="275" y="85" textAnchor="middle" fill="currentColor" fontSize="8.5" fontWeight="500" className="text-slate-400 dark:text-slate-500 font-mono">
                {isFr ? 'J-3' : 'D-3'}
              </text>
              <text x="345" y="85" textAnchor="end" fill="currentColor" fontSize="8.5" fontWeight="600" className="text-teal-600 dark:text-teal-400 font-mono">
                {isFr ? 'Aujourd’hui' : 'Today'}
              </text>
            </svg>
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* 9. 7-LAYER TRAFFIC SHIELD PREVIEW — Real-time packet sorter & growing split bars */
export function TrafficShieldPreview({ lang }: { lang: Lang }) {
  const isFr = lang === 'fr';
  const { ref, inView, hasEntered } = useInViewport(0.18);
  const [hovered, setHovered] = useState(false);
  const activeBucket = useCycleIndex(3, 2400, inView && !hovered);

  const buckets = [
    {
      label: isFr ? 'Visiteurs humains réels' : 'Verified human visitors',
      pct: '78.4%',
      icon: Users,
      text: 'text-emerald-700 dark:text-emerald-400',
      rowBg: 'bg-emerald-50/70 dark:bg-emerald-950/25',
    },
    {
      label: isFr ? 'Robots de recherche (Googlebot)' : 'Verified search bots (Googlebot)',
      pct: '9.2%',
      icon: Bot,
      text: 'text-indigo-700 dark:text-indigo-400',
      rowBg: 'bg-indigo-50/70 dark:bg-indigo-950/25',
    },
    {
      label: isFr ? 'Faux clics & robots isolés' : 'Blocked scrapers & fake clicks',
      pct: '12.4%',
      icon: ShieldCheck,
      text: 'text-rose-700 dark:text-rose-400',
      rowBg: 'bg-rose-50/70 dark:bg-rose-950/25',
    },
  ];

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={isFr ? 'Bouclier Qualité · 7 couches' : 'Quality Shield · 7 layers'}
      urlLabel={isFr ? 'Filtrage actif' : 'Active filter'}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <div className="flex-1 min-w-0 p-3 sm:p-4 flex flex-col justify-between gap-3">
        <div className="h-3 rounded-full overflow-hidden flex bg-slate-100 dark:bg-slate-800">
          <div
            className={`bg-emerald-500 ${hasEntered ? 'gseo-live-bar-x' : 'scale-x-0'}`}
            style={{ width: '78.4%' }}
          />
          <div
            className={`bg-indigo-500 ${hasEntered ? 'gseo-live-bar-x' : 'scale-x-0'}`}
            style={{ width: '9.2%', animationDelay: '220ms' }}
          />
          <div
            className={`bg-rose-500 ${hasEntered ? 'gseo-live-bar-x' : 'scale-x-0'}`}
            style={{ width: '12.4%', animationDelay: '360ms' }}
          />
        </div>

        {/* Mini live packet sorter strip */}
        <div className="h-6 rounded-md bg-slate-100/90 dark:bg-slate-900/70 px-2.5 flex items-center justify-between text-[9.5px] font-mono text-slate-500 overflow-hidden relative">
          <span>{isFr ? 'Entrée' : 'In'}</span>
          <div className="flex-1 mx-3 relative h-2 overflow-hidden">
            <span className="absolute left-0 top-0.5 w-2 h-1 rounded-full bg-emerald-500 gseo-live-shield-drop" />
            <span
              className="absolute left-0 top-0.5 w-2 h-1 rounded-full bg-rose-500 gseo-live-shield-drop"
              style={{ animationDelay: '750ms' }}
            />
            <span
              className="absolute left-0 top-0.5 w-2 h-1 rounded-full bg-indigo-500 gseo-live-shield-drop"
              style={{ animationDelay: '1500ms' }}
            />
          </div>
          <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
            {isFr ? 'Trié' : 'Filtered'}
          </span>
        </div>

        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] divide-y divide-slate-100 dark:divide-slate-800/80 flex-1 flex flex-col justify-around">
          {buckets.map((b, idx) => {
            const Icon = b.icon;
            return (
              <div
                key={b.label}
                className={`px-3 py-2 flex items-center justify-between gap-2 text-[11px] transition-colors duration-300 ${
                  idx === activeBucket ? b.rowBg : ''
                }`}
              >
                <span className="flex items-center gap-2 font-medium text-slate-900 dark:text-white truncate">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${b.text}`} />
                  <span className="truncate">{b.label}</span>
                </span>
                <span className={`font-mono tabular-nums font-bold shrink-0 ${b.text}`}>{b.pct}</span>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
          <span>{isFr ? 'Taux de conversion protégé' : 'Protected conversion rate'}</span>
          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
            {isFr ? '0 pollution bot' : '0 bot skew'}
          </span>
        </div>
      </div>
    </PreviewFrame>
  );
}

/* 10. AGENCY WHITE-LABEL STUDIO PREVIEW — Live white-label brand metamorphosis */
export function AgencyWhiteLabelPreview({ lang }: { lang: Lang }) {
  const isFr = lang === 'fr';
  const { currency } = useLocale();
  const { ref, inView, hasEntered } = useInViewport(0.15);
  const [hovered, setHovered] = useState(false);

  const brandIdx = useCycleIndex(3, 4400, inView && !hovered);
  const brandThemes = [
    {
      name: isFr ? 'Agence Horizon · Démo' : 'Horizon Agency · Demo',
      url: 'portal.agence-horizon.example',
      initial: 'H',
      accent: 'amber' as const,
      bgBtn: 'bg-amber-600',
      softBg: 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
      bannerBorder: 'border-amber-200/80 dark:border-amber-900/50',
      bannerGrad:
        'from-amber-50/90 via-white to-slate-50 dark:from-amber-950/30 dark:via-[#0F1623] dark:to-slate-900/80',
      kicker: 'text-amber-700 dark:text-amber-400',
    },
    {
      name: isFr ? 'Studio Solis · Démo' : 'Solis Studio · Demo',
      url: 'app.studio-solis.example',
      initial: 'S',
      accent: 'teal' as const,
      bgBtn: 'bg-teal-600',
      softBg: 'bg-teal-500/12 text-teal-800 dark:text-teal-300',
      bannerBorder: 'border-teal-200/80 dark:border-teal-900/50',
      bannerGrad:
        'from-teal-50/90 via-white to-slate-50 dark:from-teal-950/30 dark:via-[#0F1623] dark:to-slate-900/80',
      kicker: 'text-teal-700 dark:text-teal-400',
    },
    {
      name: isFr ? 'Collectif Nord · Démo' : 'North Collective · Demo',
      url: 'seo.collectif-nord.example',
      initial: 'N',
      accent: 'indigo' as const,
      bgBtn: 'bg-indigo-600',
      softBg: 'bg-indigo-500/12 text-indigo-800 dark:text-indigo-300',
      bannerBorder: 'border-indigo-200/80 dark:border-indigo-900/50',
      bannerGrad:
        'from-indigo-50/90 via-white to-slate-50 dark:from-indigo-950/30 dark:via-[#0F1623] dark:to-slate-900/80',
      kicker: 'text-indigo-700 dark:text-indigo-400',
    },
  ];
  const brand = brandThemes[brandIdx];

  const activeClients = useAnimatedCounter(12, hasEntered, 750);
  const managedSites = useAnimatedCounter(28, hasEntered, 800);
  const paidEur = useAnimatedCounter(1860, hasEntered, 900);
  const avgScore = useAnimatedCounter(86, hasEntered, 850);
  const pendingEur = 290;

  const clients = [
    {
      name: 'Atelier Kora',
      initial: 'A',
      meta: isFr ? '3 site(s) · 1 alerte' : '3 site(s) · 1 alert',
      score: 89,
      tone: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40',
    },
    {
      name: isFr ? 'Boutique Démo' : 'Demo Boutique',
      initial: 'B',
      meta: isFr ? '2 site(s) · 1 fact. attente' : '2 site(s) · 1 pending inv.',
      score: 64,
      tone: 'text-amber-700 bg-amber-50 dark:text-amber-300 dark:bg-amber-950/40',
    },
    {
      name: isFr ? 'Clinique Démo' : 'Horizon Clinic',
      initial: 'C',
      meta: isFr ? '1 site(s)' : '1 site(s)',
      score: 92,
      tone: 'text-emerald-700 bg-emerald-50 dark:text-emerald-300 dark:bg-emerald-950/40',
    },
  ];

  return (
    <PreviewFrame
      lang={lang}
      sectionLabel={isFr ? 'Tour de contrôle Agence' : 'Agency Command Center'}
      urlLabel={brand.url}
      accent={brand.accent}
      stageRef={ref}
      paused={hovered || !inView}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      <aside className="hidden md:flex flex-col w-36 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1320] p-2 gap-1">
        <div className={`px-2 py-1.5 rounded-lg flex items-center gap-1.5 text-[10px] font-semibold transition-colors duration-500 ${brand.softBg}`}>
          <Building2 className="w-3 h-3 shrink-0" />
          <span className="truncate">{isFr ? 'Vue globale Agence' : 'Agency Overview'}</span>
        </div>
        <div className="px-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 flex items-center gap-1.5 text-[10px] font-medium">
          <Users className="w-3 h-3 shrink-0" />
          <span className="truncate">{isFr ? 'Gestion des clients' : 'Client Management'}</span>
        </div>

        <div className="my-1.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/80 dark:bg-slate-900/60 px-2 py-1.5 flex items-center justify-between gap-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="w-4 h-4 rounded bg-slate-200/80 dark:bg-slate-800 flex items-center justify-center text-slate-500 shrink-0">
              <Building2 className="w-2.5 h-2.5" />
            </span>
            <span className="text-[9.5px] font-medium text-slate-700 dark:text-slate-300 truncate">
              {isFr ? 'Choisir un client…' : 'Select a client…'}
            </span>
          </div>
          <ChevronDown className="w-2.5 h-2.5 text-slate-400 shrink-0" />
        </div>

        <div className="border-t border-slate-100 dark:border-slate-800 pt-1.5 space-y-0.5">
          {[
            { icon: FileText, label: isFr ? 'Factures & Devis' : 'Invoices & Quotes' },
            { icon: UserCog, label: isFr ? 'Équipe & Rôles' : 'Team & Roles' },
            { icon: Palette, label: isFr ? 'Marque blanche & Tarifs' : 'White-label & Pricing' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="px-2 py-1.5 rounded-lg text-slate-600 dark:text-slate-400 flex items-center gap-1.5 text-[10px] font-medium"
              >
                <Icon className="w-3 h-3 shrink-0" />
                <span className="truncate">{item.label}</span>
              </div>
            );
          })}
        </div>
      </aside>

      <div className="flex-1 min-w-0 p-3 sm:p-3.5 flex flex-col gap-2.5 bg-[#F8FAFC] dark:bg-[#0B101B]">
        <div
          className={`rounded-xl border bg-gradient-to-br p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-colors duration-500 ${brand.bannerBorder} ${brand.bannerGrad}`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              key={`brand-logo-${brandIdx}`}
              className={`w-9 h-9 rounded-xl flex items-center justify-center text-white font-display font-bold text-sm shadow-xs shrink-0 transition-colors duration-500 gseo-live-fade-in ${brand.bgBtn}`}
            >
              {brand.initial}
            </div>
            <div className="min-w-0">
              <p className={`text-[9px] font-semibold uppercase tracking-wider transition-colors duration-500 ${brand.kicker}`}>
                {isFr ? 'Marque blanche active' : 'Active white-label'}
              </p>
              <p
                key={`brand-name-${brandIdx}`}
                className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-tight truncate gseo-live-fade-in"
              >
                {brand.name}
              </p>
              <p className="text-[10px] text-slate-600 dark:text-slate-400 truncate">
                {isFr ? 'Pilotez vos clients, factures et équipes.' : 'Manage clients, billing, and team.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block relative w-24 h-12 rounded-lg overflow-hidden border border-slate-200/70 dark:border-slate-700/60 shrink-0">
              <img
                src={agencyTeamImg}
                alt={
                  isFr
                    ? 'Équipe d’agence marketing collaborant sur les comptes clients'
                    : 'Digital agency team collaborating on client accounts'
                }
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-[50%_18%]"
              />
            </div>
            <div className="flex items-center gap-1.5 text-[10px]">
              <span className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 font-medium whitespace-nowrap">
                <FilePlus2 className="w-3 h-3 shrink-0" />
                <span>{isFr ? 'Devis' : 'Quote'}</span>
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-white font-semibold whitespace-nowrap shadow-xs transition-colors duration-500 ${brand.bgBtn}`}>
                <Plus className="w-3 h-3 shrink-0" />
                <span>{isFr ? 'Client' : 'Client'}</span>
              </span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 gap-1">
              <span className="truncate">{isFr ? 'Clients actifs' : 'Active clients'}</span>
              <Users className={`w-3 h-3 shrink-0 transition-colors duration-500 ${brand.kicker}`} />
            </div>
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight">
              {activeClients}
            </p>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
              {isFr ? '14 total · 4 membres' : '14 total · 4 members'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 gap-1">
              <span className="truncate">{isFr ? 'Sites sous gestion' : 'Managed sites'}</span>
              <Globe className="w-3 h-3 text-teal-600 dark:text-teal-400 shrink-0" />
            </div>
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight">
              {managedSites}
            </p>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
              {isFr ? 'Sur vos comptes clients' : 'Across client accounts'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 gap-1">
              <span className="truncate">{isFr ? 'CA encaissé' : 'Collected'}</span>
              <Wallet className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <p className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight truncate">
              {formatMoneyConverted(paidEur, 'EUR', currency, lang)}
            </p>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
              {formatMoneyConverted(pendingEur, 'EUR', currency, lang)} {isFr ? 'attente' : 'pending'}
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-0.5">
            <div className="flex items-center justify-between text-[9.5px] text-slate-500 dark:text-slate-400 gap-1">
              <span className="truncate">{isFr ? 'Score SEO moyen' : 'Avg. SEO score'}</span>
              <TrendingUp className="w-3 h-3 text-indigo-600 dark:text-indigo-400 shrink-0" />
            </div>
            <p className="font-display text-lg font-bold text-slate-900 dark:text-white font-mono tabular-nums leading-tight">
              {avgScore}/100
            </p>
            <p className="text-[9px] text-slate-500 dark:text-slate-400 truncate">
              {isFr ? '3 devis ouverts' : '3 open quotes'}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 flex-1 min-h-0">
          <div className="sm:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] overflow-hidden flex flex-col">
            <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="font-display text-[11px] font-semibold text-slate-900 dark:text-white truncate">
                {isFr ? 'Portefeuille clients' : 'Client portfolio'}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 h-6 px-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[9.5px] text-slate-400">
                <Search className="w-2.5 h-2.5" />
                <span>{isFr ? 'Filtrer un client…' : 'Filter clients…'}</span>
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 flex flex-col justify-around">
              {clients.map((c, idx) => (
                <div
                  key={c.name}
                  className={`px-3 py-2 flex items-center justify-between gap-2 transition-colors duration-300 ${
                    idx === brandIdx ? 'bg-slate-50/80 dark:bg-slate-900/40' : ''
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-white font-bold text-[11px] shrink-0 transition-colors duration-500 ${brand.bgBtn}`}>
                      {c.initial}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-slate-900 dark:text-white truncate">{c.name}</p>
                      <p className="text-[9.5px] text-slate-500 dark:text-slate-400 truncate">{c.meta}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold font-mono tabular-nums ${c.tone}`}>
                      {c.score}/100
                    </span>
                    <span className="hidden sm:inline-flex w-6 h-6 rounded-lg border border-slate-200 dark:border-slate-700 items-center justify-center text-slate-500">
                      <Copy className="w-2.5 h-2.5" />
                    </span>
                    <span className="inline-flex items-center gap-1 h-6 px-2 rounded-lg bg-slate-900 dark:bg-teal-600 text-white text-[9.5px] font-semibold">
                      <span>{isFr ? 'Ouvrir' : 'Open'}</span>
                      <ArrowRight className="w-2.5 h-2.5" />
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="sm:col-span-4 flex flex-col gap-2">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-1.5">
              <p className="font-display text-[10.5px] font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Gestion de l’agence' : 'Agency management'}
              </p>
              <div className="space-y-1">
                {[
                  { icon: FileText, label: isFr ? 'Factures & Devis' : 'Invoices & Quotes' },
                  { icon: Palette, label: isFr ? 'Marque blanche' : 'White-label' },
                ].map((q) => {
                  const Icon = q.icon;
                  return (
                    <div
                      key={q.label}
                      className="px-2 py-1.5 rounded-lg border border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-1.5 text-[9.5px]"
                    >
                      <span className="flex items-center gap-1.5 font-medium text-slate-800 dark:text-slate-200 truncate">
                        <Icon className="w-3 h-3 text-slate-500 shrink-0" />
                        <span className="truncate">{q.label}</span>
                      </span>
                      <ArrowRight className="w-2.5 h-2.5 text-slate-400 shrink-0" />
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] p-2.5 space-y-1.5 flex-1">
              <p className="font-display text-[10.5px] font-semibold text-slate-900 dark:text-white">
                {isFr ? 'Priorités portefeuille' : 'Portfolio priorities'}
              </p>
              <div className="p-2 rounded-lg border border-rose-200 dark:border-rose-900/50 bg-rose-50/70 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 flex items-start gap-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-[9.5px] font-semibold truncate">
                    {isFr ? '1 facture en attente' : '1 pending invoice'}
                  </p>
                  <p className="text-[9px] opacity-80 font-mono tabular-nums truncate">
                    {formatMoneyConverted(pendingEur, 'EUR', currency, lang)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </PreviewFrame>
  );
}
