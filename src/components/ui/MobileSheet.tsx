import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface MobileSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Native slide-up bottom sheet on mobile (< md) and centered dialog on desktop (md+).
 * Respects safe-area insets, locks background scroll, and closes on Escape / backdrop tap.
 */
export const MobileSheet: React.FC<MobileSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'md:max-w-lg',
  children,
  footer,
}) => {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[72] flex flex-col justify-end md:items-center md:justify-center md:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title || 'Dialogue'}
    >
      <div
        className="fixed inset-0 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[2px]"
        onClick={onClose}
      />
      <div
        className={`gseo-sheet-in relative z-10 w-full ${maxWidthClass} max-h-[90dvh] md:max-h-[85vh] rounded-t-3xl md:rounded-2xl border-t md:border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F1623] shadow-2xl flex flex-col overflow-hidden`}
      >
        <div className="md:hidden pt-2.5 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {(title || subtitle) && (
          <div className="px-5 py-3 md:py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-start justify-between gap-3 shrink-0">
            <div className="min-w-0">
              {title && (
                <h3 className="font-display font-semibold text-base text-slate-950 dark:text-white truncate">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="min-h-[40px] min-w-[40px] -m-1 inline-flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto gseo-scroll px-5 py-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))] md:pb-5">
          {children}
        </div>

        {footer && (
          <div className="px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom,0px))] md:pb-3.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0B101B]/80 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};
