import React from 'react';
import { formatShortDate, formatWeekdayShort } from '../utils/dates';
import type { PeriodSnapshotMetrics } from '../utils/taskHistory';

interface PeriodSnapshotStripProps {
  mode: 'week' | 'month';
  metrics: PeriodSnapshotMetrics;
}

export const PeriodSnapshotStrip: React.FC<PeriodSnapshotStripProps> = ({
  mode,
  metrics,
}) => {
  const periodLabel = mode === 'week' ? 'Week' : 'Month';
  const peakLabel = metrics.peakDayDate
    ? `${metrics.peakDayPoints} pts · ${formatWeekdayShort(metrics.peakDayDate)} ${formatShortDate(metrics.peakDayDate)}`
    : '—';

  return (
    <div
      aria-label={`${periodLabel} snapshot metrics`}
      className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 sm:grid-cols-3 lg:grid-cols-6"
    >
      <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Completion
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-900">
          {metrics.completed}/{metrics.total}{' '}
          <span className="text-xs font-semibold text-emerald-700">
            ({metrics.completionRate}%)
          </span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Remaining pts
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-900">
          {metrics.remainingPoints}{' '}
          <span className="text-xs font-normal text-slate-500">
            / {metrics.points} planned
          </span>
        </div>
      </div>

      <div
        className={`rounded-lg border px-2.5 py-2 ${
          metrics.overdue > 0
            ? 'border-rose-200 bg-rose-50/70'
            : 'border-slate-200/80 bg-slate-50/70'
        }`}
      >
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Overdue
        </div>
        <div
          className={`tabular-nums mt-0.5 text-sm font-bold ${
            metrics.overdue > 0 ? 'text-rose-700' : 'text-slate-900'
          }`}
        >
          {metrics.overdue}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Skipped
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-bold text-slate-900">
          {metrics.skipped}
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          4W / monthly
        </div>
        <div className="tabular-nums mt-0.5 text-sm font-bold text-violet-900">
          {metrics.fourWeekCompleted}/{metrics.fourWeekTotal}{' '}
          <span className="text-xs font-normal text-slate-500">done</span>
        </div>
      </div>

      <div className="rounded-lg border border-slate-200/80 bg-slate-50/70 px-2.5 py-2">
        <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
          Peak day
        </div>
        <div className="tabular-nums mt-0.5 truncate text-sm font-bold text-slate-900" title={peakLabel}>
          {peakLabel}
        </div>
      </div>
    </div>
  );
};
