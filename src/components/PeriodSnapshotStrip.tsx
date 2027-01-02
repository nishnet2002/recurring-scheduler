import React from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { formatShortDate, formatWeekdayShort } from '../utils/dates';
import type { PeriodSnapshotMetrics } from '../utils/taskHistory';

interface PeriodSnapshotStripProps {
  mode: 'week' | 'month';
  metrics: PeriodSnapshotMetrics;
}

/**
 * Single hairline-divided telemetry rail summarizing the active week or month.
 * Collapses behind a compact Summary toggle on mobile while staying expanded on sm+.
 */
export const PeriodSnapshotStrip: React.FC<PeriodSnapshotStripProps> = ({
  mode,
  metrics,
}) => {
  const [mobileExpanded, setMobileExpanded] = React.useState(false);
  const detailsId = React.useId();
  const periodLabel = mode === 'week' ? 'Week' : 'Month';
  const peakLabel = metrics.peakDayDate
    ? `${metrics.peakDayPoints} pts · ${formatWeekdayShort(metrics.peakDayDate)} ${formatShortDate(metrics.peakDayDate)}`
    : '—';

  const metricsGrid = (
    <div className="grid grid-cols-2 gap-x-4 gap-y-2.5 sm:grid-cols-3 lg:grid-cols-6 lg:gap-0 lg:divide-x lg:divide-[var(--rs-border)]">
      <div className="lg:pr-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          Completion
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-ink)]">
          {metrics.completed}/{metrics.total}{' '}
          <span className="text-xs font-semibold text-[var(--rs-success-ink)]">
            ({metrics.completionRate}%)
          </span>
        </div>
      </div>

      <div className="lg:px-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          Remaining pts
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-ink)]">
          {metrics.remainingPoints}{' '}
          <span className="text-xs font-normal text-[var(--rs-ink-muted)]">
            / {metrics.points} planned
          </span>
        </div>
      </div>

      <div className="lg:px-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          Overdue
        </div>
        <div
          className={`tabular-nums mt-0.5 text-sm font-semibold leading-snug ${
            metrics.overdue > 0 ? 'text-[var(--rs-danger-ink)]' : 'text-[var(--rs-ink)]'
          }`}
        >
          {metrics.overdue}
        </div>
      </div>

      <div className="lg:px-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          Skipped
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-ink)]">
          {metrics.skipped}
        </div>
      </div>

      <div className="lg:px-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          4W / monthly
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-periodic-ink)]">
          {metrics.fourWeekCompleted}/{metrics.fourWeekTotal}{' '}
          <span className="text-xs font-normal text-[var(--rs-ink-muted)]">done</span>
        </div>
      </div>

      <div className="lg:pl-4">
        <div className="text-[0.6875rem] font-medium text-[var(--rs-ink-muted)]">
          Peak day
        </div>
        <div
          className="tabular-nums mt-0.5 truncate text-sm font-semibold leading-snug text-[var(--rs-ink)]"
          title={peakLabel}
        >
          {peakLabel}
        </div>
      </div>
    </div>
  );

  return (
    <section
      aria-label={`${periodLabel} snapshot metrics`}
      className="border-t border-[var(--rs-border)] pt-2.5 sm:pt-3"
    >
      {/* Mobile compact summary row + expandable toggle */}
      <div className="flex items-center justify-between gap-2 sm:hidden">
        <p className="tabular-nums text-xs font-medium text-[var(--rs-ink-secondary)]">
          <strong className="text-[var(--rs-success-ink)]">{metrics.completed}</strong> done ·{' '}
          <strong className="text-[var(--rs-ink)]">{metrics.remainingPoints}</strong> pts left
          {metrics.overdue > 0 && (
            <>
              {' '}· <strong className="text-[var(--rs-danger-ink)]">{metrics.overdue}</strong> due
            </>
          )}
        </p>
        <button
          type="button"
          aria-expanded={mobileExpanded}
          aria-controls={detailsId}
          onClick={() => setMobileExpanded((v) => !v)}
          className="rs-btn-ghost inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--rs-accent-text)]"
        >
          <span>Summary</span>
          {mobileExpanded ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
        </button>
      </div>

      <div id={detailsId} className={mobileExpanded ? 'mt-2.5 block' : 'hidden sm:block'}>
        {metricsGrid}
      </div>
    </section>
  );
};
