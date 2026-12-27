import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { DailyRollup, Lang, TrackingEventBuffer } from '../../../../shared/types';
import { formatMoneyConverted } from '../../../../shared/worldData';

interface KpiSparklineCardsProps {
  lang: Lang;
  currency: string;
  period: string;
  rollups: DailyRollup[];
  eventsBuffer: TrackingEventBuffer[];
  totals: {
    visitors: number;
    sessions: number;
    conversions: number;
    revenueEst: number;
  };
  avgBounce: string;
  avgDuration: number;
  convRate: string;
  avgSessionsPerVisitor: string;
  activeSection: string;
  onSelectSection: (section: 'audience' | 'behavior' | 'conversions') => void;
}

interface SparkPoint {
  label: string;
  visitors: number;
  sessions: number;
  bounce: number;
  conversions: number;
  revenue: number;
}

function computeDeltaPct(values: number[]): number | null {
  const valid = values.filter((v) => Number.isFinite(v));
  if (valid.length < 4) return null;
  const mid = Math.floor(valid.length / 2);
  const firstHalf = valid.slice(0, mid);
  const secondHalf = valid.slice(mid);
  const avgFirst = firstHalf.reduce((s, v) => s + v, 0) / firstHalf.length;
  const avgSecond = secondHalf.reduce((s, v) => s + v, 0) / secondHalf.length;
  if (avgFirst === 0 && avgSecond === 0) return null;
  if (avgFirst === 0) return 100;
  return Number((((avgSecond - avgFirst) / Math.abs(avgFirst)) * 100).toFixed(1));
}

export const KpiSparklineCards: React.FC<KpiSparklineCardsProps> = ({
  lang,
  currency,
  period,
  rollups,
  eventsBuffer,
  totals,
  avgBounce,
  avgDuration,
  convRate,
  avgSessionsPerVisitor,
  activeSection,
  onSelectSection,
}) => {
  const isFr = lang === 'fr';

  const series = useMemo<SparkPoint[]>(() => {
    if (rollups.length >= 2) {
      return rollups.slice(-24).map((r) => ({
        label: r.day.slice(5), // MM-DD
        visitors: r.uniqueVisitors,
        sessions: r.sessions,
        bounce: Number(r.bounceRatePct.toFixed(1)),
        conversions: r.conversions,
        revenue: Number((r.revenueEstimatedUsd || 0).toFixed(2)),
      }));
    }
    // Honest fallback: bucket real events by hour (no synthetic curves!)
    const buckets = new Map<string, SparkPoint>();
    for (const ev of eventsBuffer) {
      const d = new Date(ev.occurredAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}h`;
      const existing = buckets.get(key) || {
        label: key,
        visitors: 0,
        sessions: 0,
        bounce: 0,
        conversions: 0,
        revenue: 0,
      };
      if (!ev.trafficKind || ev.trafficKind === 'human') {
        existing.visitors += 1;
        existing.sessions += 1;
        if (ev.eventName === 'conversion' || ev.eventName === 'purchase' || ev.eventName === 'form_submit') {
          existing.conversions += 1;
          existing.revenue += ev.revenueUsd || 0;
        }
      }
      buckets.set(key, existing);
    }
    const pts = Array.from(buckets.values()).slice(-16);
    if (pts.length === 1) {
      return [pts[0], { ...pts[0], label: isFr ? 'Actuel' : 'Now' }];
    }
    return pts;
  }, [rollups, eventsBuffer, isFr]);

  const hasLiveRecentHit = useMemo(() => {
    const cutoff = Date.now() - 30 * 60_000;
    return eventsBuffer.some((ev) => Date.parse(ev.occurredAt) >= cutoff);
  }, [eventsBuffer]);

  const cards = useMemo(() => {
    const revFormatted = formatMoneyConverted(totals.revenueEst, 'USD', currency, lang);
    return [
      {
        id: 'visitors' as const,
        target: 'audience' as const,
        label: isFr ? `Visiteurs uniques (${period})` : `Unique visitors (${period})`,
        value: totals.visitors.toLocaleString('fr-FR'),
        sub: isFr ? 'Mesuré directement' : 'Directly measured',
        color: '#0D9488',
        chartType: 'area' as const,
        dataKey: 'visitors' as const,
        delta: computeDeltaPct(series.map((p) => p.visitors)),
        invertDelta: false,
        formatTooltip: (v: number) => `${v.toLocaleString('fr-FR')} ${isFr ? 'visiteurs' : 'visitors'}`,
      },
      {
        id: 'sessions' as const,
        target: 'audience' as const,
        label: isFr ? 'Sessions & récurrence' : 'Sessions & recurrence',
        value: totals.sessions.toLocaleString('fr-FR'),
        sub: `${avgSessionsPerVisitor} ${isFr ? 'sess./visiteur' : 'sess./visitor'}`,
        color: '#6366F1',
        chartType: 'area' as const,
        dataKey: 'sessions' as const,
        delta: computeDeltaPct(series.map((p) => p.sessions)),
        invertDelta: false,
        formatTooltip: (v: number) => `${v.toLocaleString('fr-FR')} sessions`,
      },
      {
        id: 'bounce' as const,
        target: 'behavior' as const,
        label: isFr ? 'Taux de rebond & durée' : 'Bounce rate & duration',
        value: `${avgBounce}%`,
        sub: `${isFr ? 'durée moy.' : 'avg duration'} ${avgDuration}s`,
        color: '#F59E0B',
        chartType: 'line' as const,
        dataKey: 'bounce' as const,
        delta: computeDeltaPct(series.map((p) => p.bounce)),
        invertDelta: true,
        formatTooltip: (v: number) => `${v.toFixed(1)}%`,
      },
      {
        id: 'conversions' as const,
        target: 'conversions' as const,
        label: isFr ? 'Conversions suivies' : 'Tracked conversions',
        value: totals.conversions.toLocaleString('fr-FR'),
        sub: `${isFr ? 'taux' : 'rate'} ${convRate}% · ${isFr ? 'mesuré' : 'measured'}`,
        color: '#10B981',
        chartType: 'bar' as const,
        dataKey: 'conversions' as const,
        delta: computeDeltaPct(series.map((p) => p.conversions)),
        invertDelta: false,
        formatTooltip: (v: number) => `${v.toLocaleString('fr-FR')} conv.`,
      },
      {
        id: 'revenue' as const,
        target: 'conversions' as const,
        label: isFr ? 'Revenu attribué' : 'Attributed revenue',
        value: revFormatted,
        sub: isFr ? `Estimation · ${currency}` : `Estimate · ${currency}`,
        color: '#0EA5E9',
        chartType: 'area' as const,
        dataKey: 'revenue' as const,
        delta: computeDeltaPct(series.map((p) => p.revenue)),
        invertDelta: false,
        formatTooltip: (v: number) => formatMoneyConverted(v, 'USD', currency, lang),
      },
    ];
  }, [totals, currency, lang, isFr, period, avgSessionsPerVisitor, avgBounce, avgDuration, convRate, series]);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
      {cards.map((kpi) => {
        const isActive = activeSection === kpi.target;
        const deltaGood =
          kpi.delta === null ? null : kpi.invertDelta ? kpi.delta <= 0 : kpi.delta >= 0;

        return (
          <button
            key={kpi.id}
            type="button"
            onClick={() => onSelectSection(kpi.target)}
            className={`group text-left rounded-2xl border bg-white dark:bg-[#0F1623] p-4 flex flex-col justify-between transition-all hover:border-teal-400/60 dark:hover:border-teal-500/50 ${
              isActive
                ? 'border-teal-500/60 dark:border-teal-500/50 shadow-sm'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div>
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 leading-snug">
                  {kpi.label}
                </p>
                {hasLiveRecentHit && kpi.id === 'visitors' && (
                  <span
                    className="inline-flex items-center gap-1 shrink-0 text-[9px] font-mono font-semibold text-emerald-600 dark:text-emerald-400"
                    title={isFr ? 'Activité réelle détectée il y a moins de 30 min' : 'Live activity within 30m'}
                  >
                    <span className="relative flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                    </span>
                    LIVE
                  </span>
                )}
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2 flex-wrap">
                <p className="font-mono text-xl xl:text-2xl font-bold tabular-nums text-slate-950 dark:text-white leading-tight truncate">
                  {kpi.value}
                </p>
                {kpi.delta !== null && (
                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold ${
                      kpi.delta === 0
                        ? 'text-slate-400'
                        : deltaGood
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                    }`}
                  >
                    {kpi.delta === 0 ? (
                      <Minus className="w-3 h-3" />
                    ) : kpi.delta > 0 ? (
                      <ArrowUpRight className="w-3 h-3" />
                    ) : (
                      <ArrowDownRight className="w-3 h-3" />
                    )}
                    {Math.abs(kpi.delta)}%
                  </span>
                )}
              </div>
              <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate">{kpi.sub}</p>
            </div>

            {/* Real inline sparkline under each KPI */}
            <div className="mt-3 h-12 w-full">
              {series.length >= 2 ? (
                <ResponsiveContainer width="100%" height="100%">
                  {kpi.chartType === 'bar' ? (
                    <BarChart data={series} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                      <Tooltip
                        cursor={{ fill: 'rgba(148,163,184,0.12)' }}
                        contentStyle={{
                          backgroundColor: '#0F1623',
                          border: '1px solid #1E293B',
                          borderRadius: '8px',
                          padding: '4px 8px',
                          fontSize: '11px',
                          color: '#F8FAFC',
                        }}
                        labelFormatter={(lbl) => String(lbl)}
                        formatter={(val) => [kpi.formatTooltip(Number(val)), '']}
                      />
                      <Bar dataKey={kpi.dataKey} fill={kpi.color} radius={[3, 3, 0, 0]} />
                    </BarChart>
                  ) : kpi.chartType === 'line' ? (
                    <LineChart data={series} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F1623',
                          border: '1px solid #1E293B',
                          borderRadius: '8px',
                          padding: '4px 8px',
                          fontSize: '11px',
                          color: '#F8FAFC',
                        }}
                        labelFormatter={(lbl) => String(lbl)}
                        formatter={(val) => [kpi.formatTooltip(Number(val)), '']}
                      />
                      <Line
                        type="monotone"
                        dataKey={kpi.dataKey}
                        stroke={kpi.color}
                        strokeWidth={2}
                        dot={false}
                        activeDot={{ r: 3, strokeWidth: 0, fill: kpi.color }}
                      />
                    </LineChart>
                  ) : (
                    <AreaChart data={series} margin={{ top: 4, right: 2, left: 2, bottom: 2 }}>
                      <defs>
                        <linearGradient id={`spark-${kpi.id}`} x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={kpi.color} stopOpacity={0.28} />
                          <stop offset="95%" stopColor={kpi.color} stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0F1623',
                          border: '1px solid #1E293B',
                          borderRadius: '8px',
                          padding: '4px 8px',
                          fontSize: '11px',
                          color: '#F8FAFC',
                        }}
                        labelFormatter={(lbl) => String(lbl)}
                        formatter={(val) => [kpi.formatTooltip(Number(val)), '']}
                      />
                      <Area
                        type="monotone"
                        dataKey={kpi.dataKey}
                        stroke={kpi.color}
                        strokeWidth={2}
                        fill={`url(#spark-${kpi.id})`}
                        dot={false}
                        activeDot={{ r: 3, strokeWidth: 0, fill: kpi.color }}
                      />
                    </AreaChart>
                  )}
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-end">
                  <div className="w-full border-b border-dashed border-slate-200 dark:border-slate-700 pb-1 text-[10px] font-mono text-slate-400">
                    {isFr ? 'En attente de points réels' : 'Awaiting real points'}
                  </div>
                </div>
              )}
            </div>
          </button>
        );
      })}
    </div>
  );
};
