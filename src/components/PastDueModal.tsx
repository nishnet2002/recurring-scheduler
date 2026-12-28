import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  FastForward,
  X,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import type { TaskAttention } from '../utils/taskAttention';
import { MobilePageShell } from './MobilePageShell';
import { NativeDialog } from './NativeDialog';

interface PastDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  overdueOccurrences: TaskOccurrence[];
  atRiskTasks: Array<{ task: TaskDefinition; attention: TaskAttention }>;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  todayIso: string;
  onMarkDone: (occurrence: TaskOccurrence) => void;
  onBulkMarkDone?: (occurrences: TaskOccurrence[]) => void;
  onBulkSkipAll?: (occurrences: TaskOccurrence[]) => void;
  onMoveToDate: (occurrence: TaskOccurrence, suggestedDate: string) => void;
  onRequestSkip: (occurrence: TaskOccurrence) => void;
  asPage?: boolean;
}

export const PastDueModal: React.FC<PastDueModalProps> = ({
  isOpen,
  onClose,
  overdueOccurrences,
  atRiskTasks,
  tasks,
  classes,
  todayIso,
  onMarkDone,
  onBulkMarkDone,
  onBulkSkipAll,
  onMoveToDate,
  onRequestSkip,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  const titleId = React.useId();
  const [selectedIds, setSelectedIds] = React.useState<Set<string>>(() => new Set());

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedIds(new Set());
      return;
    }
    const valid = new Set(overdueOccurrences.map((o) => o.occurrenceId));
    setSelectedIds((prev) => {
      const next = new Set<string>();
      for (const id of prev) {
        if (valid.has(id)) next.add(id);
      }
      return next;
    });
  }, [isOpen, overdueOccurrences]);

  if (!isOpen) return null;

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.classCode, c]));
  const allSelected =
    overdueOccurrences.length > 0 && selectedIds.size === overdueOccurrences.length;
  const selectedOccurrences = overdueOccurrences.filter((o) =>
    selectedIds.has(o.occurrenceId),
  );

  const toggleSelect = (occurrenceId: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(occurrenceId)) next.delete(occurrenceId);
      else next.add(occurrenceId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(overdueOccurrences.map((o) => o.occurrenceId)));
    }
  };

  const body = (
    <div className="space-y-5">
      {/* At-Risk / 3+ Consecutive Misses Section */}
      {atRiskTasks.length > 0 && (
        <section aria-label="Tasks missed 3 or more times in a row" className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            <span>Overlooked 3+ times in a row ({atRiskTasks.length})</span>
          </div>
          <div className="space-y-2">
            {atRiskTasks.map(({ task, attention }) => {
              const color = classMap.get(task.classCode)?.colorHex ?? '#4F46E5';
              return (
                <div
                  key={task.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {task.label}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {task.id}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {formatCadenceLabel(task.cadenceType, task.intervalDays)} ·{' '}
                      {attention.lastCompletedDate
                        ? `Last done ${formatFullDate(attention.lastCompletedDate)}`
                        : 'Not completed yet'}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-full border border-rose-200 bg-rose-100 px-2.5 py-1 text-xs font-bold text-rose-800">
                    {attention.consecutiveMisses}× missed in a row
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Past-Due Pending Occurrences */}
      <section aria-label="Past-due pending tasks" className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Past-due pending tasks ({overdueOccurrences.length})
          </h3>
          {overdueOccurrences.length > 0 && (onBulkMarkDone || onBulkSkipAll) && (
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleSelectAll}
                className="h-4 w-4 rounded border-slate-300 text-indigo-600"
              />
              Select all
            </label>
          )}
        </div>

        {overdueOccurrences.length > 0 && (onBulkMarkDone || onBulkSkipAll) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 p-2.5">
            {onBulkMarkDone && (
              <button
                type="button"
                disabled={selectedOccurrences.length === 0}
                onClick={() => {
                  onBulkMarkDone(selectedOccurrences);
                  setSelectedIds(new Set());
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Mark selected done ({selectedOccurrences.length})
              </button>
            )}
            {onBulkSkipAll && (
              <button
                type="button"
                onClick={() => {
                  onBulkSkipAll(overdueOccurrences);
                  setSelectedIds(new Set());
                  onClose();
                }}
                className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
              >
                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                Skip all &amp; rebalance
              </button>
            )}
          </div>
        )}

        {overdueOccurrences.length === 0 ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-center text-xs font-medium text-emerald-900">
            All past-due tasks are caught up.
          </div>
        ) : (
          <div className="space-y-2">
            {overdueOccurrences.map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const color = classMap.get(task.classCode)?.colorHex ?? '#4F46E5';
              const checked = selectedIds.has(occ.occurrenceId);

              return (
                <div
                  key={occ.occurrenceId}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    {onBulkMarkDone && (
                      <input
                        type="checkbox"
                        aria-label={`Select ${task.label} on ${occ.scheduledDate}`}
                        checked={checked}
                        onChange={() => toggleSelect(occ.occurrenceId)}
                        className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 text-indigo-600"
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-sm font-semibold text-slate-900">
                          {task.label}
                        </span>
                        <span
                          className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                          style={{ backgroundColor: color }}
                        >
                          {task.id}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-rose-700">
                        Planned for {formatFullDate(occ.scheduledDate)}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onMarkDone(occ)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPageMode) onClose();
                        onMoveToDate(occ, todayIso);
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Move
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!isPageMode) onClose();
                        onRequestSkip(occ);
                      }}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      Skip
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );

  if (isPageMode) {
    return (
      <MobilePageShell
        title="Catch-Up"
        subtitle={`${overdueOccurrences.length} past due`}
        ariaLabel="Past-due tasks and missed streaks"
        onBack={onClose}
      >
        {body}
      </MobilePageShell>
    );
  }

  return (
    <NativeDialog
      isOpen={isOpen}
      onClose={onClose}
      ariaLabelledBy={titleId}
      maxWidthClass="max-w-xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-xs sm:px-5 sm:py-4">
        <div className="flex items-center gap-2">
          <Clock className="h-5 w-5 text-rose-600" aria-hidden="true" />
          <h1 id={titleId} className="text-base font-bold text-slate-900">
            Catch-Up &amp; Missed Streaks
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          aria-label="Close catch-up dialog"
        >
          <X className="h-5 w-5" aria-hidden="true" />
        </button>
      </div>

      <div className="p-4 sm:p-5">{body}</div>
    </NativeDialog>
  );
};
