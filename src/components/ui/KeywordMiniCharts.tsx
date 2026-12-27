import React, { useId, useMemo, useState } from 'react';
import type {
  KeywordRecord,
  Lang,
  SemanticSurveillanceOpportunity,
  SerpObservation,
} from '../../../shared/types';

export interface MiniPoint {
  label: string;
  value: number;
  displayValue: string;
}

export function buildOpportunitySeries(
  opp: SemanticSurveillanceOpportunity,
  lang: Lang
): { points: MiniPoint[]; bars: number[]; tone: 'emerald' | 'teal' | 'amber'; isRealSerp?: boolean } {
  const endVol = Math.max(0, opp.volumeMonthly || 0);
  const growth = opp.growthPct || 0;
  const tone = growth >= 100 ? 'emerald' : growth >= 20 ? 'teal' : 'amber';
  if (endVol <= 0) {
    return { points: [], bars: [], tone, isRealSerp: false };
  }
  const points: MiniPoint[] = [
    {
      label: lang === 'fr' ? 'Volume actuel' : 'Current volume',
      value: endVol,
      displayValue: `${endVol.toLocaleString('fr-FR')}/mois`,
    },
  ];
  return { points, bars: [], tone, isRealSerp: false };
}

export function buildKeywordSeries(
  kw: KeywordRecord,
  observations: SerpObservation[],
  lang: Lang
): {
  points: MiniPoint[];
  bars: number[];
  tone: 'emerald' | 'teal' | 'amber' | 'rose';
  badgeText: string;
  isRealSerp: boolean;
} {
  const norm = kw.term.trim().toLowerCase();
  const matched = observations
    .filter((o) => o.term.trim().toLowerCase() === norm && o.position !== null)
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));

  if (matched.length >= 2) {
    const slice = matched.slice(-7);
    const points: MiniPoint[] = slice.map((obs) => {
      const pos = Math.max(1, Math.min(100, obs.position ?? 50));
      const d = new Date(obs.observedAt);
      const label = Number.isNaN(d.getTime())
        ? obs.engine.toUpperCase()
        : d.toLocaleDateString(lang === 'fr' ? 'fr-FR' : 'en-US', { day: '2-digit', month: 'short' });
      return {
        label: `${label} · ${obs.engine}`,
        value: Math.max(5, 102 - pos),
        displayValue: `#${pos} (${obs.engine})`,
      };
    });

    const firstPos = slice[0].position ?? 50;
    const lastPos = slice[slice.length - 1].position ?? 50;
    const netDelta = firstPos - lastPos;
    const bars = slice.slice(-6).map((o) => {
      const p = Math.max(1, Math.min(100, o.position ?? 50));
      return Math.max(18, Math.min(98, 105 - p));
    });
    while (bars.length < 6) bars.unshift(bars[0] ?? 40);

    const tone = netDelta > 0 ? 'emerald' : netDelta < 0 ? 'rose' : 'teal';
    const badgeText =
      netDelta > 0 ? `#${lastPos} (+${netDelta})` : netDelta < 0 ? `#${lastPos} (${netDelta})` : `#${lastPos}`;
    return { points, bars, tone, badgeText, isRealSerp: true };
  }

  const curPos = kw.positionObserved ? Math.max(1, Math.min(100, kw.positionObserved)) : null;
  const delta = kw.positionDelta || 0;
  if (curPos !== null) {
    const tone = delta > 0 ? 'emerald' : delta < 0 ? 'rose' : 'teal';
    const badgeText = delta > 0 ? `#${curPos} (+${delta})` : delta < 0 ? `#${curPos} (${delta})` : `#${curPos}`;
    return {
      points: [
        {
          label: lang === 'fr' ? 'Dernier relevé' : 'Latest check',
          value: Math.max(6, 102 - curPos),
          displayValue: `#${curPos}`,
        },
      ],
      bars: [],
      tone,
      badgeText,
      isRealSerp: false,
    };
  }

  return {
    points: [],
    bars: [],
    tone: 'teal',
    badgeText: kw.volumeEst > 0 ? `${kw.volumeEst.toLocaleString('fr-FR')}` : '—',
    isRealSerp: false,
  };
}

const TONE_COLORS = {
  emerald: {
    stroke: '#10b981',
    fill: '#10b981',
    bar: 'bg-emerald-500',
    badge: 'text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
  },
  teal: {
    stroke: '#0d9488',
    fill: '#0d9488',
    bar: 'bg-teal-500',
    badge: 'text-teal-700 dark:text-teal-300',
    dot: 'bg-teal-500',
  },
  amber: {
    stroke: '#f59e0b',
    fill: '#f59e0b',
    bar: 'bg-amber-500',
    badge: 'text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
  rose: {
    stroke: '#f43f5e',
    fill: '#f43f5e',
    bar: 'bg-rose-500',
    badge: 'text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
  },
};

function buildSmoothPath(coords: Array<{ x: number; y: number }>): string {
  if (coords.length === 0) return '';
  if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
  let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
  for (let i = 0; i < coords.length - 1; i += 1) {
    const p0 = coords[i];
    const p1 = coords[i + 1];
    const cx = ((p0.x + p1.x) / 2).toFixed(1);
    d += ` C ${cx} ${p0.y.toFixed(1)}, ${cx} ${p1.y.toFixed(1)}, ${p1.x.toFixed(1)} ${p1.y.toFixed(1)}`;
  }
  return d;
}

export const KeywordTelemetryStrip: React.FC<{
  points: MiniPoint[];
  bars: number[];
  tone: 'emerald' | 'teal' | 'amber' | 'rose';
  badgeText: string;
  caption: string;
  compact?: boolean;
  onClick?: () => void;
  title?: string;
}> = ({ points, bars, tone, badgeText, caption, compact = false, onClick, title }) => {
  const gradId = useId().replace(/:/g, '');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const palette = TONE_COLORS[tone];

  const width = compact ? 86 : 104;
  const height = compact ? 32 : 38;
  const padX = 4;
  const padY = 5;

  const { linePath, areaPath, coords } = useMemo(() => {
    const vals = points.map((p) => p.value);
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = Math.max(1, max - min);
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const pts = points.map((p, idx) => ({
      x: padX + (points.length <= 1 ? innerW / 2 : (idx / (points.length - 1)) * innerW),
      y: padY + (1 - (p.value - min) / span) * innerH,
    }));
    const lp = buildSmoothPath(pts);
    const last = pts[pts.length - 1] || { x: width - padX, y: height - padY };
    const first = pts[0] || { x: padX, y: height - padY };
    const ap = `${lp} L ${last.x.toFixed(1)} ${height} L ${first.x.toFixed(1)} ${height} Z`;
    return { linePath: lp, areaPath: ap, coords: pts };
  }, [points, width, height]);

  const hasRealSeries = points.length >= 2;
  const activePoint = hoverIdx !== null ? points[hoverIdx] : points[points.length - 1];
  const lastCoord = coords[coords.length - 1];

  const Wrapper = onClick ? 'button' : 'div';

  if (!hasRealSeries) {
    return (
      <Wrapper
        {...(onClick ? { type: 'button' as const, onClick } : {})}
        title={title || 'En attente de relevés SERP réels (aucune courbe simulée)'}
        className={`rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 ${
          compact ? 'px-2.5 py-1.5 gap-2' : 'px-3 py-2 gap-2.5'
        } inline-flex items-center shrink-0 text-left ${
          onClick ? 'hover:border-teal-500/60 cursor-pointer' : ''
        }`}
      >
        <div className="flex flex-col">
          <span className="text-[9px] font-mono text-slate-400 truncate max-w-[92px]">{caption}</span>
          <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
            {points.length === 1 ? points[0].displayValue : 'En attente de relevés'}
          </span>
        </div>
        <div className="w-px self-stretch bg-slate-200/80 dark:bg-slate-800" aria-hidden="true" />
        <div className="flex flex-col items-end min-w-[44px]">
          <span className={`text-[10px] font-mono tabular-nums font-semibold ${palette.badge}`}>{badgeText}</span>
          <span className="text-[8.5px] font-mono text-slate-400">
            {points.length}/2
          </span>
        </div>
      </Wrapper>
    );
  }

  return (
    <Wrapper
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      title={title}
      className={`group relative rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 ${
        compact ? 'px-2 py-1.5 gap-2' : 'px-2.5 py-2 gap-2.5'
      } inline-flex items-center shrink-0 text-left transition-colors ${
        onClick ? 'hover:border-teal-500/60 cursor-pointer' : ''
      }`}
    >
      {/* 1. Statistical Evolution Curve Graph (Real Observed Points Only) */}
      <div className="flex flex-col">
        <div className="flex items-center justify-between gap-1.5 text-[9px] font-mono leading-none mb-0.5">
          <span className="text-slate-500 dark:text-slate-400 truncate max-w-[68px]">
            {hoverIdx !== null ? activePoint?.label : caption}
          </span>
          <span className={`font-semibold tabular-nums ${palette.badge}`}>
            {hoverIdx !== null ? activePoint?.displayValue : ''}
          </span>
        </div>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="overflow-visible block"
          role="img"
          aria-label={`Courbe statistique ${caption}`}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette.fill} stopOpacity="0.28" />
              <stop offset="100%" stopColor={palette.fill} stopOpacity="0.02" />
            </linearGradient>
          </defs>
          <line
            x1={padX}
            y1={height / 2}
            x2={width - padX}
            y2={height / 2}
            stroke="currentColor"
            className="text-slate-200 dark:text-slate-800"
            strokeDasharray="2 2"
            strokeWidth="1"
          />
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={palette.stroke}
            strokeWidth="1.9"
            strokeLinecap="round"
          />
          {lastCoord && (
            <>
              <circle
                cx={lastCoord.x}
                cy={lastCoord.y}
                r="4.5"
                fill={palette.stroke}
                opacity="0.24"
                className="animate-ping"
              />
              <circle cx={lastCoord.x} cy={lastCoord.y} r="2.5" fill={palette.stroke} />
            </>
          )}
          {coords.map((pt, idx) => (
            <g key={points[idx]?.label || idx}>
              {hoverIdx === idx && (
                <circle cx={pt.x} cy={pt.y} r="3" fill={palette.stroke} stroke="#ffffff" strokeWidth="1.2" />
              )}
              <rect
                x={pt.x - width / Math.max(2, coords.length * 2)}
                y={0}
                width={width / Math.max(1, coords.length)}
                height={height}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            </g>
          ))}
        </svg>
      </div>

      {/* Divider */}
      <div className="w-px self-stretch bg-slate-200/80 dark:bg-slate-800" aria-hidden="true" />

      {/* 2. Real Mini Bar Graph */}
      <div className="flex flex-col items-end justify-between min-w-[54px]">
        <div className="inline-flex items-center gap-1 text-[9.5px] font-mono tabular-nums font-semibold leading-none mb-1">
          <span className={`w-1.5 h-1.5 rounded-full ${palette.dot} animate-pulse shrink-0`} />
          <span className={palette.badge}>{badgeText}</span>
        </div>
        <div
          className={`flex items-end gap-[2.5px] ${compact ? 'h-[20px]' : 'h-[24px]'}`}
          aria-hidden="true"
        >
          {bars.map((pct, i) => (
            <span
              key={i}
              className={`w-[5px] rounded-t-xs transition-all duration-500 ${palette.bar} ${
                i === bars.length - 1 ? 'opacity-100' : i >= bars.length - 3 ? 'opacity-80' : 'opacity-45'
              }`}
              style={{
                height: `${Math.max(22, pct)}%`,
              }}
            />
          ))}
        </div>
        <span className="text-[8.5px] font-mono text-slate-400 leading-none mt-0.5">Réel</span>
      </div>
    </Wrapper>
  );
};
