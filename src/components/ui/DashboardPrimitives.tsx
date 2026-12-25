import React from 'react';

interface RadialScoreGaugeProps {
  value: number;
  max?: number;
  size?: number;
  strokeWidth?: number;
  label?: string;
  sublabel?: string;
  tone?: 'auto' | 'emerald' | 'teal' | 'amber' | 'rose' | 'indigo';
  className?: string;
}

const TONE_HEX: Record<Exclude<RadialScoreGaugeProps['tone'], 'auto' | undefined>, string> = {
  emerald: '#10B981',
  teal: '#14B8A6',
  amber: '#F59E0B',
  rose: '#F43F5E',
  indigo: '#6366F1',
};

export const RadialScoreGauge: React.FC<RadialScoreGaugeProps> = ({
  value,
  max = 100,
  size = 112,
  strokeWidth = 9,
  label,
  sublabel,
  tone = 'auto',
  className = '',
}) => {
  const safeVal = Math.max(0, Math.min(max, Number.isFinite(value) ? value : 0));
  const pct = max > 0 ? safeVal / max : 0;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct);

  const resolvedTone =
    tone && tone !== 'auto'
      ? TONE_HEX[tone]
      : pct >= 0.8
        ? TONE_HEX.emerald
        : pct >= 0.55
          ? TONE_HEX.amber
          : TONE_HEX.rose;

  return (
    <div className={`inline-flex flex-col items-center gap-1.5 ${className}`}>
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            className="text-slate-200 dark:text-slate-800"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={resolvedTone}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            style={{ transition: 'stroke-dashoffset 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="font-mono font-extrabold tabular-nums text-slate-950 dark:text-white leading-none" style={{ fontSize: Math.max(15, Math.round(size * 0.24)) }}>
            {Math.round(safeVal)}
          </span>
          {max === 100 && (
            <span className="text-[10px] font-medium text-slate-400 mt-0.5">/100</span>
          )}
        </div>
      </div>
      {label && <p className="text-xs font-semibold text-slate-900 dark:text-white text-center leading-tight">{label}</p>}
      {sublabel && <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center leading-tight">{sublabel}</p>}
    </div>
  );
};

interface CleanKpiTileProps {
  label: string;
  value: string | number;
  hint?: string;
  icon?: React.ReactNode;
  accent?: 'teal' | 'emerald' | 'indigo' | 'amber' | 'rose' | 'slate';
  delta?: string;
  className?: string;
}

const ACCENT_BAR: Record<NonNullable<CleanKpiTileProps['accent']>, string> = {
  teal: 'text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50',
  emerald: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
  indigo: 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/50',
  amber: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
  rose: 'text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/50',
  slate: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800',
};

export const CleanKpiTile: React.FC<CleanKpiTileProps> = ({
  label,
  value,
  hint,
  icon,
  accent = 'teal',
  delta,
  className = '',
}) => (
  <div
    className={`rounded-2xl border border-slate-200/90 dark:border-slate-800/90 bg-white dark:bg-[#0D1320] p-5 flex flex-col justify-between gap-3 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 transition-colors ${className}`}
  >
    <div className="flex items-start justify-between gap-3">
      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{label}</p>
      {icon && (
        <span className={`w-8 h-8 rounded-xl inline-flex items-center justify-center shrink-0 ${ACCENT_BAR[accent]}`}>
          {icon}
        </span>
      )}
    </div>
    <div className="flex items-baseline justify-between gap-2">
      <p className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-slate-950 dark:text-white">
        {value}
      </p>
      {delta && (
        <span className={`text-xs font-semibold tabular-nums ${delta.startsWith('-') ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
          {delta}
        </span>
      )}
    </div>
    {hint && <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">{hint}</p>}
  </div>
);

interface CleanProgressRowProps {
  label: string;
  score: number;
  meta?: string;
}

export const CleanProgressRow: React.FC<CleanProgressRowProps> = ({ label, score, meta }) => {
  const safe = Math.max(0, Math.min(100, Math.round(score)));
  const barColor =
    safe >= 80
      ? 'bg-emerald-500'
      : safe >= 55
        ? 'bg-amber-400'
        : 'bg-rose-500';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{label}</span>
        <div className="flex items-center gap-2 shrink-0">
          {meta && <span className="text-[11px] text-slate-400">{meta}</span>}
          <span className="font-mono font-bold tabular-nums text-slate-950 dark:text-white">{safe}</span>
        </div>
      </div>
      <div className="h-2 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${barColor}`}
          style={{ width: `${safe}%`, transition: 'width 450ms cubic-bezier(0.16, 1, 0.3, 1)' }}
        />
      </div>
    </div>
  );
};
