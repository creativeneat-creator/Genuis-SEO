import React from 'react';
import { Compass } from 'lucide-react';

export interface ExplorerButtonProps {
  onClick: () => void;
  variant?: 'soft' | 'solid';
  className?: string;
}

/**
 * Bouton universel « Explorer » — identique à WhatsAds, adapté à l'accent principal (teal) de GENIUS SEO.
 */
export const ExplorerButton: React.FC<ExplorerButtonProps> = ({
  onClick,
  variant = 'soft',
  className = '',
}) => {
  const baseClass =
    variant === 'solid'
      ? 'h-9 px-2.5 sm:px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white shadow-sm flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer'
      : 'h-9 sm:h-10 px-2.5 sm:px-3 rounded-xl border border-teal-300 bg-teal-50 hover:bg-teal-100 text-teal-800 dark:bg-teal-950/50 dark:border-teal-700 dark:text-teal-300 dark:hover:bg-teal-900/60 flex items-center gap-1.5 transition-colors shrink-0 cursor-pointer shadow-xs';

  const iconClass =
    variant === 'solid'
      ? 'w-4 h-4 shrink-0 text-white'
      : 'w-4 h-4 shrink-0 text-teal-600 dark:text-teal-400';

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Ouvrir GENIUS EXPLORER (Ctrl+K)"
      title="GENIUS EXPLORER — Rechercher produits, entreprises et services (Ctrl+K)"
      className={`${baseClass} ${className}`.trim()}
    >
      <Compass className={iconClass} />
      <span className="hidden sm:inline text-xs font-extrabold">Explorer</span>
    </button>
  );
};
