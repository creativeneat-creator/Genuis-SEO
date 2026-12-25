import React from 'react';

interface ScrollPanelProps {
  children: React.ReactNode;
  maxHeightClass?: string;
  className?: string;
}

/**
 * Reusable vertical scroll container preventing unbounded stacked lists.
 * Scrollbar appears automatically only when content exceeds the height limit.
 */
export function ScrollPanel({ children, maxHeightClass = 'max-h-[340px]', className = '' }: ScrollPanelProps) {
  return (
    <div className={`gseo-scroll ${maxHeightClass} pr-1 ${className}`}>
      {children}
    </div>
  );
}
