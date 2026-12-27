import React from 'react';

/**
 * Locks background document scrolling while a desktop modal or drawer overlay is open.
 * Disabled on mobile because sub-views render as full document-scrolled pages.
 */
export function useBodyScrollLock(locked: boolean): void {
  React.useEffect(() => {
    if (!locked || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    const prevOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevOverflow;
      document.body.style.overscrollBehavior = prevOverscroll;
    };
  }, [locked]);
}
