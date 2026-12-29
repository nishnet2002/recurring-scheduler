import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PeriodNavBarProps {
  mode: 'week' | 'month';
  label: string;
  subtitle?: string;
  disablePrev: boolean;
  disableNext: boolean;
  onPrev: () => void;
  onToday: () => void;
  onNext: () => void;
  compact?: boolean;
  /** Hide Prev/Today/Next buttons below `md` when the floating mobile nav pill handles them. */
  hideControlsOnMobile?: boolean;
}

export const PeriodNavBar: React.FC<PeriodNavBarProps> = ({
  mode,
  label,
  subtitle,
  disablePrev,
  disableNext,
  onPrev,
  onToday,
  onNext,
  compact = false,
  hideControlsOnMobile = false,
}) => {
  const prevLabel = mode === 'week' ? 'Previous week' : 'Previous month';
  const nextLabel = mode === 'week' ? 'Next week' : 'Next month';

  return (
    <div
      className={`flex flex-wrap items-center gap-3 ${
        compact
          ? 'rs-panel justify-between rounded-xl px-3.5 py-2.5 sm:px-4'
          : ''
      }`}
    >
      <div
        className={`${
          hideControlsOnMobile ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center rounded-lg border border-[var(--rs-border-strong)] bg-[var(--rs-surface)]`}
      >
        <button
          type="button"
          disabled={disablePrev}
          onClick={onPrev}
          className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-l-[7px] p-2 text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={prevLabel}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onToday}
          className="min-h-10 cursor-pointer border-x border-[var(--rs-border)] px-3.5 py-1.5 text-xs font-semibold text-[var(--rs-ink)] hover:bg-[var(--rs-surface-subtle)]"
        >
          Today
        </button>
        <button
          type="button"
          disabled={disableNext}
          onClick={onNext}
          className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-r-[7px] p-2 text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={nextLabel}
        >
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className={compact ? 'text-right' : 'min-w-[160px] sm:min-w-[230px]'}>
        <h2
          className={`tabular-nums tracking-tight font-semibold text-[var(--rs-ink)] ${
            compact ? 'text-sm' : 'text-lg leading-snug'
          }`}
        >
          {label}
        </h2>
        {subtitle && (
          <p className="hidden text-xs text-[var(--rs-ink-muted)] sm:block">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
