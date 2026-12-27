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
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useIsMobile } from '../hooks/useIsMobile';
import type {
  ClassMetadata,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatFullDate } from '../utils/dates';
import type { TaskAttention } from '../utils/taskAttention';
import { MobilePageShell } from './MobilePageShell';

interface PastDueModalProps {
  isOpen: boolean;
  onClose: () => void;
  overdueOccurrences: TaskOccurrence[];
  atRiskTasks: Array<{ task: TaskDefinition; attention: TaskAttention }>;
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  todayIso: string;
  onMarkDone: (occurrence: TaskOccurrence) => void;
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
  onMoveToDate,
  onRequestSkip,
  asPage,
}) => {
  const detectedMobile = useIsMobile();
  const isPageMode = asPage ?? detectedMobile;
  useBodyScrollLock(isOpen && !isPageMode);

  if (!isOpen) return null;

  const taskMap = new Map(tasks.map((t) => [t.id, t]));
  const classMap = new Map(classes.map((c) => [c.classCode, c]));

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
                      <span
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {task.id}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {task.label}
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
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
            Past-due pending tasks ({overdueOccurrences.length})
          </h3>
        </div>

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

              return (
                <div
                  key={occ.occurrenceId}
                  className="flex flex-col gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:flex-row sm:items-center sm:justify-between"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                        style={{ backgroundColor: color }}
                      >
                        {task.id}
                      </span>
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {task.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-rose-700">
                      Planned for {formatFullDate(occ.scheduledDate)}
                    </p>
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
    <div
      className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-slate-900/45 p-2 backdrop-blur-[1px] sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Past-due tasks and missed streaks"
    >
      <div className="flex max-h-[calc(100dvh-1rem)] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-4 py-3 sm:px-5 sm:py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-rose-600" />
            <h2 className="text-base font-bold text-slate-900">
              Catch-Up & Missed Streaks
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
            aria-label="Close catch-up dialog"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5">
          {body}
        </div>
      </div>
    </div>
  );
};
