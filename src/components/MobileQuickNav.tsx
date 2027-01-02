import React from 'react';
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react';

interface MobileQuickNavProps {
  mode: 'week' | 'month';
  disablePrev: boolean;
  disableNext: boolean;
  onPrev: () => void;
  onToday: () => void;
  onNext: () => void;
}

/**
 * Docked bottom navigation bar for mobile Plan Week & Month views.
 * Uses a flush bottom-anchored rail so interactive day cards never sit trapped
 * behind a floating pill.
 */
export const MobileQuickNav: React.FC<MobileQuickNavProps> = ({
  mode,
  disablePrev,
  disableNext,
  onPrev,
  onToday,
  onNext,
}) => (
  <nav
    aria-label="Mobile quick navigation"
    className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-2 border-t border-[var(--rs-border)] bg-[var(--rs-surface)] px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom,0px))] shadow-[var(--rs-shadow-sm)] md:hidden"
  >
    <button
      type="button"
      disabled={disablePrev}
      onClick={onPrev}
      aria-label={mode === 'week' ? 'Previous week' : 'Previous month'}
      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:opacity-40"
    >
      <ChevronLeft className="h-5 w-5" aria-hidden="true" />
    </button>

    <button
      type="button"
      onClick={onToday}
      className="rs-btn-primary inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl px-6 text-xs font-semibold"
    >
      <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Today</span>
    </button>

    <button
      type="button"
      disabled={disableNext}
      onClick={onNext}
      aria-label={mode === 'week' ? 'Next week' : 'Next month'}
      className="inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:opacity-40"
    >
      <ChevronRight className="h-5 w-5" aria-hidden="true" />
    </button>
  </nav>
);
