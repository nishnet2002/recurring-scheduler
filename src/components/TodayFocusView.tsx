import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  FastForward,
  RotateCcw,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { formatCadenceLabel, getDefaultClassColor } from '../data/seedData';
import type {
  ClassMetadata,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { addDays, formatFullDate, formatShortDate } from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import type { PlanTabId } from '../utils/mobileRoute';
import type { TaskAttention } from '../utils/taskAttention';
import { CategoryBadge } from './CategoryBadge';

interface TodayFocusViewProps {
  todayIso: string;
  occurrences: TaskOccurrence[];
  overdueOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  taskAttentionMap?: Map<string, TaskAttention>;
  onToggleComplete: (occurrence: TaskOccurrence) => void;
  onToggleChecklistItem?: (occurrence: TaskOccurrence, itemId: string) => void;
  onRequestSkip: (occurrence: TaskOccurrence) => void;
  onOpenMoveModal: (occurrence: TaskOccurrence) => void;
  onSelectTask: (taskId: string) => void;
  onOpenPastDue: () => void;
  onOpenPlan?: (tab?: PlanTabId) => void;
}

/**
 * Focused daily view highlighting today's tasks, overdue catch-up items,
 * daily workload progress, and a compact 3-day upcoming preview.
 */
export const TodayFocusView: React.FC<TodayFocusViewProps> = ({
  todayIso,
  occurrences,
  overdueOccurrences,
  tasks,
  classes,
  settings,
  taskAttentionMap,
  onToggleComplete,
  onToggleChecklistItem,
  onRequestSkip,
  onOpenMoveModal,
  onSelectTask,
  onOpenPastDue,
  onOpenPlan,
}) => {
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const todayOccurrences = React.useMemo(
    () =>
      occurrences
        .filter((o) => o.scheduledDate === todayIso && taskMap.has(o.taskId))
        .sort((a, b) => {
          const order = { pending: 0, completed: 1, skipped: 2 };
          return (
            order[a.status] - order[b.status] ||
            (taskMap.get(a.taskId)?.label ?? a.taskId).localeCompare(
              taskMap.get(b.taskId)?.label ?? b.taskId,
            )
          );
        }),
    [occurrences, todayIso, taskMap],
  );

  const nextThreeEnd = addDays(todayIso, 3);
  const upNextOccurrences = React.useMemo(
    () =>
      occurrences
        .filter(
          (o) =>
            o.status === 'pending' &&
            o.scheduledDate > todayIso &&
            o.scheduledDate <= nextThreeEnd &&
            taskMap.has(o.taskId),
        )
        .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate))
        .slice(0, 6),
    [occurrences, todayIso, nextThreeEnd, taskMap],
  );

  const todayActiveCount = todayOccurrences.filter(
    (o) => o.status !== 'skipped',
  ).length;
  const todaySkippedCount = todayOccurrences.filter(
    (o) => o.status === 'skipped',
  ).length;
  const todayActivePoints = todayOccurrences
    .filter((o) => o.status !== 'skipped')
    .reduce((sum, o) => sum + (taskMap.get(o.taskId)?.effortWeight ?? 1), 0);
  const todayCompletedCount = todayOccurrences.filter(
    (o) => o.status === 'completed',
  ).length;
  const todayPendingCount = todayOccurrences.filter((o) => o.status === 'pending').length;

  const summarySubtitle =
    todayPendingCount > 0
      ? `${todayPendingCount} left to do · ${todayCompletedCount} done${
          todaySkippedCount > 0 ? ` · ${todaySkippedCount} skipped` : ''
        }`
      : todayCompletedCount > 0
        ? `All ${todayCompletedCount} ${
            todayCompletedCount === 1 ? 'task' : 'tasks'
          } done today!${todaySkippedCount > 0 ? ` (${todaySkippedCount} skipped)` : ''}`
        : todaySkippedCount > 0
          ? `All clear for today · ${todaySkippedCount} skipped`
          : 'No tasks scheduled today—enjoy the breathing room.';

  const loadVisual = getLoadVisual(todayActivePoints, settings.dailyCapacityPoints);
  const fillPct = Math.min(
    100,
    Math.round((todayActivePoints / Math.max(1, settings.dailyCapacityPoints)) * 100),
  );

  return (
    <div className="space-y-4">
      {/* Today Header & Progress */}
      <section
        aria-label="Today focus summary"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
        style={{ background: loadVisual.headerGradient }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-indigo-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                Today
              </span>
              <span
                className={`rounded border px-2 py-0.5 text-[11px] font-bold ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
              >
                {loadVisual.label}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold text-slate-900">
              {formatFullDate(todayIso)}
            </h2>
            <p className="mt-0.5 text-xs text-slate-700">{summarySubtitle}</p>
          </div>

          <div className="w-full max-w-[260px] rounded-xl border border-slate-200/80 bg-white/85 px-3.5 py-2.5 backdrop-blur-xs">
            <div className="tabular-nums flex items-center justify-between gap-2 text-xs font-semibold text-slate-800">
              <span>Today&apos;s effort</span>
              <span>
                {todayActiveCount} {todayActiveCount === 1 ? 'task' : 'tasks'} ·{' '}
                {todayActivePoints}/{settings.dailyCapacityPoints} pts
              </span>
            </div>
            <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-900/10">
              <div
                className="h-full rounded-full transition-all duration-200"
                style={{
                  width: `${todayActivePoints > 0 ? Math.max(10, fillPct) : 0}%`,
                  background: loadVisual.barGradient,
                }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Overdue Catch-Up Quick List */}
      {overdueOccurrences.length > 0 && (
        <section
          aria-label="Overdue tasks"
          className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-amber-900">
              <Clock className="h-4 w-4 text-amber-700" aria-hidden="true" />
              <span>Overdue ({overdueOccurrences.length})</span>
            </div>
            <button
              type="button"
              onClick={onOpenPastDue}
              className="cursor-pointer rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100/70"
            >
              Bulk Catch-Up
            </button>
          </div>
          <div className="mt-3 space-y-2">
            {overdueOccurrences.slice(0, 5).map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const cls = classMap.get(task.classCode);
              const color = cls?.colorHex ?? getDefaultClassColor(task.classCode);
              return (
                <div
                  key={occ.occurrenceId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5"
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="min-w-0">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      className="cursor-pointer text-left text-sm font-semibold text-slate-900 hover:text-indigo-700 hover:underline"
                    >
                      {task.label}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <CategoryBadge classMeta={cls} classCode={task.classCode} size="xs" />
                      <span className="font-medium text-rose-700">
                        Was due {formatShortDate(occ.scheduledDate)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleComplete(occ)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Done
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestSkip(occ)}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                      Skip
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenMoveModal(occ)}
                      title={`Move ${task.label}`}
                      aria-label={`Move ${task.id} from ${occ.scheduledDate}`}
                      className="inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          {overdueOccurrences.length > 5 && (
            <div className="mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={onOpenPastDue}
                className="cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-100/70"
              >
                View all {overdueOccurrences.length} overdue
              </button>
            </div>
          )}
        </section>
      )}

      {/* Today's Tasks */}
      <section aria-label="Today's scheduled tasks" className="space-y-2.5">
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600">
          Scheduled for today ({todayActiveCount}
          {todaySkippedCount > 0 ? ` · ${todaySkippedCount} skipped` : ''})
        </h3>

        {todayOccurrences.length === 0 ? (
          <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-200 bg-white p-8 text-center">
            <Sparkles className="h-7 w-7 text-emerald-600" aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-slate-900">
              All clear for today
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Nothing due on {formatShortDate(todayIso)}. Check upcoming items below or
              open Plan to adjust your week.
            </p>
            {onOpenPlan && (
              <button
                type="button"
                onClick={() => onOpenPlan('week')}
                className="mt-3 inline-flex min-h-9 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Open Week in Plan
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayOccurrences.map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const cls = classMap.get(task.classCode);
              const color = cls?.colorHex ?? getDefaultClassColor(task.classCode);
              const isCompleted = occ.status === 'completed';
              const isSkipped = occ.status === 'skipped';
              const attention = taskAttentionMap?.get(task.id);

              return (
                <article
                  key={occ.occurrenceId}
                  className={`flex flex-col gap-3 rounded-xl border p-3.5 shadow-2xs transition-colors sm:flex-row sm:items-center sm:justify-between ${
                    isCompleted
                      ? 'border-emerald-200 bg-emerald-50/50'
                      : isSkipped
                        ? 'border-slate-200 bg-slate-50 opacity-75'
                        : 'border-slate-200 bg-white'
                  }`}
                  style={{ borderLeftWidth: '4px', borderLeftColor: color }}
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      title={`View history for ${task.label}`}
                      className={`block cursor-pointer text-left text-sm font-bold hover:underline ${
                        isCompleted || isSkipped
                          ? 'text-slate-500 line-through'
                          : 'text-slate-900'
                      }`}
                    >
                      {task.label}
                    </button>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <CategoryBadge classMeta={cls} classCode={task.classCode} />
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {formatCadenceLabel(
                          task.cadenceType,
                          task.intervalDays,
                          task.nthWeekdayRule,
                          task.recurrenceMode,
                        )}{' '}
                        · {task.effortWeight} pt{task.effortWeight === 1 ? '' : 's'}
                      </span>
                      {attention?.isAtRisk && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-800">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          {attention.consecutiveMisses}× missed
                        </span>
                      )}
                    </div>
                    {task.checklist && task.checklist.length > 0 && !isSkipped && (
                      <ul className="mt-2 rounded-lg border border-slate-200/80 bg-slate-50/70 p-1.5">
                        {task.checklist.map((step) => {
                          const checked = (occ.completedChecklistIds ?? []).includes(step.id);
                          return (
                            <li key={step.id}>
                              <label className="flex min-h-9 cursor-pointer select-none touch-manipulation items-center gap-2 rounded-md px-1.5 py-1.5 text-xs text-slate-800 hover:bg-white/80">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={!onToggleChecklistItem}
                                  onChange={() => onToggleChecklistItem?.(occ, step.id)}
                                  className="h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600"
                                />
                                <span className={checked ? 'text-slate-500 line-through' : ''}>
                                  {step.text}
                                </span>
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {occ.note && (
                      <p className="mt-1.5 inline-flex items-center gap-1 text-xs text-slate-600">
                        <StickyNote
                          className="h-3.5 w-3.5 shrink-0 text-indigo-600"
                          aria-hidden="true"
                        />
                        <span>{occ.note}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                    {!isSkipped && (
                      <button
                        type="button"
                        onClick={() => onToggleComplete(occ)}
                        className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                          isCompleted
                            ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                            : 'bg-emerald-700 text-white hover:bg-emerald-800'
                        }`}
                      >
                        {isCompleted ? (
                          <>
                            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                            Undo
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Mark Done
                          </>
                        )}
                      </button>
                    )}
                    {!isCompleted && !isSkipped && (
                      <>
                        <button
                          type="button"
                          onClick={() => onRequestSkip(occ)}
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100"
                        >
                          <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Skip
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenMoveModal(occ)}
                          title={`Move ${task.label}`}
                          aria-label={`Move ${task.id} from ${occ.scheduledDate}`}
                          className="inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        >
                          <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Up Next (Next 3 Days) */}
      {upNextOccurrences.length > 0 && (
        <section
          aria-label="Coming up in the next 3 days"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
              <CalendarClock className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <span>Up next (next 3 days)</span>
            </div>
            {onOpenPlan && (
              <button
                type="button"
                onClick={() => onOpenPlan('week')}
                className="cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-50"
              >
                Plan week →
              </button>
            )}
          </div>
          <ul className="mt-3 divide-y divide-slate-100">
            {upNextOccurrences.map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const color =
                classMap.get(task.classCode)?.colorHex ??
                getDefaultClassColor(task.classCode);
              return (
                <li
                  key={occ.occurrenceId}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: color }}
                      aria-hidden="true"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id)}
                      className="truncate cursor-pointer font-semibold text-slate-900 hover:text-indigo-700 hover:underline"
                    >
                      {task.label}
                    </button>
                  </div>
                  <span className="tabular-nums shrink-0 font-medium text-slate-500">
                    {formatShortDate(occ.scheduledDate)}
                  </span>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
};
