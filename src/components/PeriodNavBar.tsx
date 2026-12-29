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
      className={`flex flex-wrap items-center gap-2 ${
        compact ? 'justify-between rounded-xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs sm:px-4' : ''
      }`}
    >
      <div
        className={`${
          hideControlsOnMobile ? 'hidden md:inline-flex' : 'inline-flex'
        } items-center rounded-lg border border-slate-300 bg-white`}
      >
        <button
          type="button"
          disabled={disablePrev}
          onClick={onPrev}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-l-lg p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={prevLabel}
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToday}
          className="min-h-11 cursor-pointer border-x border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
        >
          Today
        </button>
        <button
          type="button"
          disabled={disableNext}
          onClick={onNext}
          className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-r-lg p-2 text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
          aria-label={nextLabel}
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className={compact ? 'text-right' : 'min-w-[160px] sm:min-w-[230px]'}>
        <h2 className={`${compact ? 'text-sm' : 'text-base'} font-bold text-slate-900`}>
          {label}
        </h2>
        {subtitle && (
          <p className="hidden text-xs text-slate-600 sm:block">{subtitle}</p>
        )}
      </div>
    </div>
  );
};
