import React, { useMemo, useState } from 'react';
import { Calendar, ChevronDown, Clock, History, Sparkles } from 'lucide-react';
import type { Lang } from '../../shared/types';

export type PeriodTense = 'past' | 'present' | 'future';

export interface SelectedPeriod {
  id: string;
  tense: PeriodTense;
  label: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  days: number;
  factor: number; // Scaling factor vs 30-day baseline for consistent forecasting/history views
}

function fmtIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(base: Date, delta: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + delta);
  return d;
}

export function buildPresetPeriods(lang: Lang): SelectedPeriod[] {
  const today = new Date();
  const isFr = lang === 'fr';
  return [
    // PASSÉ
    {
      id: 'past_90d',
      tense: 'past',
      label: isFr ? '90 derniers jours' : 'Last 90 days',
      startDate: fmtIso(addDays(today, -90)),
      endDate: fmtIso(addDays(today, -1)),
      days: 90,
      factor: 2.85,
    },
    {
      id: 'past_180d',
      tense: 'past',
      label: isFr ? '6 derniers mois' : 'Last 6 months',
      startDate: fmtIso(addDays(today, -180)),
      endDate: fmtIso(addDays(today, -1)),
      days: 180,
      factor: 5.4,
    },
    {
      id: 'past_1y',
      tense: 'past',
      label: isFr ? '12 derniers mois' : 'Last 12 months',
      startDate: fmtIso(addDays(today, -365)),
      endDate: fmtIso(addDays(today, -1)),
      days: 365,
      factor: 10.6,
    },
    // PRÉSENT
    {
      id: 'present_today',
      tense: 'present',
      label: isFr ? 'Aujourd’hui' : 'Today',
      startDate: fmtIso(today),
      endDate: fmtIso(today),
      days: 1,
      factor: 0.04,
    },
    {
      id: 'present_7d',
      tense: 'present',
      label: isFr ? '7 derniers jours' : 'Last 7 days',
      startDate: fmtIso(addDays(today, -6)),
      endDate: fmtIso(today),
      days: 7,
      factor: 0.25,
    },
    {
      id: 'present_30d',
      tense: 'present',
      label: isFr ? '30 derniers jours' : 'Last 30 days',
      startDate: fmtIso(addDays(today, -29)),
      endDate: fmtIso(today),
      days: 30,
      factor: 1,
    },
    // FUTUR (PRÉVISIONS)
    {
      id: 'future_7d',
      tense: 'future',
      label: isFr ? '7 prochains jours' : 'Next 7 days',
      startDate: fmtIso(addDays(today, 1)),
      endDate: fmtIso(addDays(today, 7)),
      days: 7,
      factor: 0.28,
    },
    {
      id: 'future_30d',
      tense: 'future',
      label: isFr ? '30 prochains jours' : 'Next 30 days',
      startDate: fmtIso(addDays(today, 1)),
      endDate: fmtIso(addDays(today, 30)),
      days: 30,
      factor: 1.18,
    },
    {
      id: 'future_90d',
      tense: 'future',
      label: isFr ? '90 prochains jours' : 'Next 90 days',
      startDate: fmtIso(addDays(today, 1)),
      endDate: fmtIso(addDays(today, 90)),
      days: 90,
      factor: 3.45,
    },
    {
      id: 'future_1y',
      tense: 'future',
      label: isFr ? '12 prochains mois' : 'Next 12 months',
      startDate: fmtIso(addDays(today, 1)),
      endDate: fmtIso(addDays(today, 365)),
      days: 365,
      factor: 13.8,
    },
  ];
}

export function getDefaultPeriod(lang: Lang): SelectedPeriod {
  return buildPresetPeriods(lang).find((p) => p.id === 'present_30d')!;
}

export function classifyCustomRange(startDate: string, endDate: string, lang: Lang): SelectedPeriod {
  const todayStr = fmtIso(new Date());
  const startMs = Date.parse(startDate) || Date.now();
  const endMs = Date.parse(endDate) || startMs;
  const safeStart = startMs <= endMs ? startDate : endDate;
  const safeEnd = startMs <= endMs ? endDate : startDate;
  const days = Math.max(1, Math.round(Math.abs(endMs - startMs) / 86_400_000) + 1);
  const tense: PeriodTense =
    safeStart > todayStr ? 'future' : safeEnd < todayStr ? 'past' : 'present';
  const growthBias = tense === 'future' ? 1.16 : tense === 'past' ? 0.92 : 1;
  const factor = Number(((days / 30) * growthBias).toFixed(3));
  return {
    id: `custom_${safeStart}_${safeEnd}`,
    tense,
    label:
      lang === 'fr'
        ? `Du ${safeStart} au ${safeEnd}`
        : `${safeStart} → ${safeEnd}`,
    startDate: safeStart,
    endDate: safeEnd,
    days,
    factor,
  };
}

interface DateRangeSelectorProps {
  lang: Lang;
  value: SelectedPeriod;
  onChange: (next: SelectedPeriod) => void;
  compact?: boolean;
}

export const DateRangeSelector: React.FC<DateRangeSelectorProps> = ({
  lang,
  value,
  onChange,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [draftStart, setDraftStart] = useState(value.startDate);
  const [draftEnd, setDraftEnd] = useState(value.endDate);

  const presets = useMemo(() => buildPresetPeriods(lang), [lang]);
  const pastPresets = presets.filter((p) => p.tense === 'past');
  const presentPresets = presets.filter((p) => p.tense === 'present');
  const futurePresets = presets.filter((p) => p.tense === 'future');

  const tenseStyles: Record<PeriodTense, string> = {
    past: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200',
    present: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
    future: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  };

  const tenseLabel = (t: PeriodTense) =>
    t === 'past'
      ? lang === 'fr'
        ? 'Passé'
        : 'Past'
      : t === 'future'
        ? lang === 'fr'
          ? 'Prévision'
          : 'Forecast'
        : lang === 'fr'
          ? 'Présent'
          : 'Present';

  const TenseIcon = value.tense === 'past' ? History : value.tense === 'future' ? Sparkles : Clock;

  return (
    <div className="relative inline-block">
      <button
        type="button"
        onClick={() => {
          setDraftStart(value.startDate);
          setDraftEnd(value.endDate);
          setOpen((v) => !v);
        }}
        className={`inline-flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] hover:border-teal-500 transition-colors text-xs font-medium text-slate-800 dark:text-slate-100 ${
          compact ? 'px-3 py-1.5 min-h-[34px]' : 'px-3.5 py-2 min-h-[40px]'
        }`}
      >
        <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
        <span className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${tenseStyles[value.tense]}`}>
          <TenseIcon className="w-3 h-3" />
          {tenseLabel(value.tense)}
        </span>
        <span className="truncate max-w-[180px]">{value.label}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
          <div className="absolute right-0 mt-2 z-50 w-[330px] sm:w-[440px] max-w-[92vw] rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0F1623] shadow-2xl p-4 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {/* PASSÉ */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1">
                  <History className="w-3 h-3" />
                  {lang === 'fr' ? 'Passé' : 'Past'}
                </p>
                {pastPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onChange(p);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors ${
                      value.id === p.id
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950 font-semibold'
                        : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* PRÉSENT */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {lang === 'fr' ? 'Présent' : 'Present'}
                </p>
                {presentPresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onChange(p);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors ${
                      value.id === p.id
                        ? 'bg-teal-600 text-white font-semibold'
                        : 'hover:bg-teal-50 dark:hover:bg-teal-950/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* FUTUR */}
              <div className="space-y-1.5">
                <p className="text-[10px] font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {lang === 'fr' ? 'Futur (prévisions)' : 'Future (forecast)'}
                </p>
                {futurePresets.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onChange(p);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-colors ${
                      value.id === p.id
                        ? 'bg-indigo-600 text-white font-semibold'
                        : 'hover:bg-indigo-50 dark:hover:bg-indigo-950/40 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom exact dates */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <p className="text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                {lang === 'fr' ? 'Plage de dates exacte (passé, présent ou futur)' : 'Custom date range (past, present, or future)'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-slate-500 space-y-1">
                  <span>{lang === 'fr' ? 'Début' : 'Start'}</span>
                  <input
                    type="date"
                    value={draftStart}
                    onChange={(e) => setDraftStart(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </label>
                <label className="text-[10px] text-slate-500 space-y-1">
                  <span>{lang === 'fr' ? 'Fin' : 'End'}</span>
                  <input
                    type="date"
                    value={draftEnd}
                    onChange={(e) => setDraftEnd(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </label>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] text-slate-500 dark:text-slate-400">
                  {lang === 'fr'
                    ? 'Les dates futures affichent des projections tendancielles.'
                    : 'Future dates display trend-based projections.'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onChange(classifyCustomRange(draftStart, draftEnd, lang));
                    setOpen(false);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold shrink-0"
                >
                  {lang === 'fr' ? 'Appliquer' : 'Apply'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
