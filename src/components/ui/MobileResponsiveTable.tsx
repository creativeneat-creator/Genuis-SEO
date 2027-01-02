import React from 'react';
import { ChevronRight } from 'lucide-react';

export interface MobileScrollHintProps {
  className?: string;
  children: React.ReactNode;
}

/**
 * Wraps dense horizontal strips or fallback data tables with native momentum scrolling.
 */
export const MobileHorizontalTrack: React.FC<MobileScrollHintProps> = ({
  className = '',
  children,
}) => (
  <div className={`gseo-snap-x gseo-no-scrollbar flex items-stretch gap-3 ${className}`}>
    {children}
  </div>
);

export interface MobileDataCardItem {
  id: string;
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  metric?: React.ReactNode;
  metricSub?: React.ReactNode;
  meta?: React.ReactNode;
  onClick?: () => void;
}

/**
 * Clean mobile-native card row representation replacing multi-column HTML tables on phones.
 */
export const MobileDataCardList: React.FC<{
  items: MobileDataCardItem[];
  emptyText?: string;
  className?: string;
}> = ({ items, emptyText = 'Aucune donnée', className = '' }) => {
  if (items.length === 0) {
    return (
      <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className={`divide-y divide-slate-100 dark:divide-slate-800/80 ${className}`}>
      {items.map((item) => {
        const content = (
          <div className="flex items-start justify-between gap-3 w-full text-left">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                {item.title}
              </div>
              {item.subtitle && (
                <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {item.subtitle}
                </div>
              )}
              {item.meta && (
                <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                  {item.meta}
                </div>
              )}
            </div>
            {(item.metric !== undefined || item.onClick) && (
              <div className="flex items-center gap-2 shrink-0 pt-0.5">
                {item.metric !== undefined && (
                  <div className="text-right">
                    <div className="text-sm font-mono font-bold text-slate-950 dark:text-white tabular-nums">
                      {item.metric}
                    </div>
                    {item.metricSub && (
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.metricSub}
                      </div>
                    )}
                  </div>
                )}
                {item.onClick && (
                  <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </div>
            )}
          </div>
        );

        return item.onClick ? (
          <button
            key={item.id}
            type="button"
            onClick={item.onClick}
            className="w-full px-4 py-3.5 min-h-[56px] hover:bg-slate-50 dark:hover:bg-slate-800/40 active:bg-slate-100 dark:active:bg-slate-800/70 transition-colors"
          >
            {content}
          </button>
        ) : (
          <div key={item.id} className="px-4 py-3.5">
            {content}
          </div>
        );
      })}
    </div>
  );
};
