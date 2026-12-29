import React from 'react';
import { formatShortDate, formatWeekdayShort } from '../utils/dates';
import type { PeriodSnapshotMetrics } from '../utils/taskHistory';

interface PeriodSnapshotStripProps {
  mode: 'week' | 'month';
  metrics: PeriodSnapshotMetrics;
}

/**
 * Single hairline-divided telemetry rail summarizing the active week or month
 * without nested mini-card clutter.
 */
export const PeriodSnapshotStrip: React.FC<PeriodSnapshotStripProps> = ({
  mode,
  metrics,
}) => {
  const periodLabel = mode === 'week' ? 'Week' : 'Month';
  const peakLabel = metrics.peakDayDate
    ? `${metrics.peakDayPoints} pts · ${formatWeekdayShort(metrics.peakDayDate)} ${formatShortDate(metrics.peakDayDate)}`
    : '—';

  return (
    <section
      aria-label={`${periodLabel} snapshot metrics`}
      className="grid grid-cols-2 gap-x-4 gap-y-2.5 border-t border-[var(--rs-border)] pt-3 sm:grid-cols-3 lg:grid-cols-6 lg:gap-0 lg:divide-x lg:divide-[var(--rs-border)]"
    >
      <div className="lg:pr-4">
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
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
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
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
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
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
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
          Skipped
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-ink)]">
          {metrics.skipped}
        </div>
      </div>

      <div className="lg:px-4">
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
          4W / monthly
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-semibold leading-snug text-[var(--rs-periodic-ink)]">
          {metrics.fourWeekCompleted}/{metrics.fourWeekTotal}{' '}
          <span className="text-xs font-normal text-[var(--rs-ink-muted)]">done</span>
        </div>
      </div>

      <div className="lg:pl-4">
        <div className="text-[11px] font-medium text-[var(--rs-ink-muted)]">
          Peak day
        </div>
        <div
          className="tabular-nums mt-0.5 truncate text-sm font-semibold leading-snug text-[var(--rs-ink)]"
          title={peakLabel}
        >
          {peakLabel}
        </div>
      </div>
    </section>
  );
};
