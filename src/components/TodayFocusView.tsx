import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Clock,
  FastForward,
  MoreHorizontal,
  RotateCcw,
  Sparkles,
  StickyNote,
} from 'lucide-react';
import { formatCadenceLabel } from '../data/seedData';
import { useIsMobile } from '../hooks/useIsMobile';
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
import { CategoryBadge, CategoryCircle } from './CategoryBadge';
import { EffortGauge } from './EffortGauge';
import { SwipeActionRow } from './SwipeActionRow';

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
  onSelectTask: (taskId: string, occurrenceId?: string) => void;
  onOpenPastDue: () => void;
  onOpenPlan?: (tab?: PlanTabId) => void;
}

/**
 * Focused daily view highlighting today's tasks, overdue catch-up items,
 * segmented daily effort gauge, and a compact 3-day upcoming preview.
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
  const isMobile = useIsMobile();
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

  const todayPendingOccurrences = React.useMemo(
    () => todayOccurrences.filter((o) => o.status === 'pending'),
    [todayOccurrences],
  );
  const todayCompletedOccurrences = React.useMemo(
    () => todayOccurrences.filter((o) => o.status === 'completed'),
    [todayOccurrences],
  );
  const todaySkippedOccurrences = React.useMemo(
    () => todayOccurrences.filter((o) => o.status === 'skipped'),
    [todayOccurrences],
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
        ? `${
            todayCompletedCount === 1
              ? '1 task done!'
              : `All ${todayCompletedCount} tasks done!`
          }${todaySkippedCount > 0 ? ` (${todaySkippedCount} skipped)` : ''}`
        : todaySkippedCount > 0
          ? `All clear · ${todaySkippedCount} skipped`
          : 'No tasks scheduled—enjoy the breathing room.';

  const loadVisual = getLoadVisual(todayActivePoints, settings.dailyCapacityPoints);

  return (
    <div className="space-y-6">
      {/* Daily Focus Masthead */}
      <section
        aria-label="Today focus summary"
        className="rs-panel rs-surface-card rounded-2xl p-5 sm:p-6"
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-semibold leading-tight tracking-[-0.02em] text-[var(--rs-ink)] sm:text-2xl">
                {formatFullDate(todayIso)}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
              >
                <span
                  aria-hidden="true"
                  className="h-1.5 w-1.5 rounded-full"
                  style={{ backgroundColor: loadVisual.accentColor }}
                />
                {loadVisual.label}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-[var(--rs-ink-secondary)]">{summarySubtitle}</p>
          </div>

          <div className="w-full shrink-0 sm:w-64 sm:border-l sm:border-[var(--rs-border)] sm:pl-6">
            <div className="tabular-nums mb-2 flex items-baseline justify-between gap-2 text-xs">
              <span className="font-semibold text-[var(--rs-ink-secondary)]">
                <span>Effort</span>
              </span>
              <span className="font-medium text-[var(--rs-ink)]">
                {todayActiveCount} {todayActiveCount === 1 ? 'task' : 'tasks'} ·{' '}
                {todayActivePoints}/{settings.dailyCapacityPoints} pts
              </span>
            </div>
            <EffortGauge
              points={todayActivePoints}
              capacity={settings.dailyCapacityPoints}
              label="Daily effort load"
              size="md"
            />
          </div>
        </div>
      </section>

      {/* Overdue Catch-Up Queue */}
      {overdueOccurrences.length > 0 && (
        <section
          aria-label="Overdue tasks"
          className="overflow-hidden rounded-2xl border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--rs-warning-border)] px-4 py-3 sm:px-5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--rs-warning-ink)]">
                <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Overdue ({overdueOccurrences.length})</span>
              </div>
              <span className="text-[11px] font-medium text-[var(--rs-warning-ink)] opacity-80 sm:hidden">
                Swipe → done · ← move/skip
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenPastDue}
              className="min-h-9 cursor-pointer rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
            >
              Bulk Catch-Up
            </button>
          </div>

          <ul className="divide-y divide-[var(--rs-warning-border)] bg-[var(--rs-surface)]">
            {overdueOccurrences.slice(0, 5).map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const cls = classMap.get(task.classCode);
              return (
                <li key={occ.occurrenceId}>
                  <SwipeActionRow
                    enabled={isMobile}
                    leadingAction={{
                      label: 'Done',
                      tone: 'success',
                      icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
                      onCommit: () => onToggleComplete(occ),
                      dismissOnCommit: true,
                    }}
                    trailingActions={[
                      {
                        id: 'move',
                        label: 'Move',
                        ariaLabel: `Move ${task.id} from ${occ.scheduledDate}`,
                        icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
                        tone: 'accent',
                        onClick: () => onOpenMoveModal(occ),
                      },
                      {
                        id: 'skip',
                        label: 'Skip',
                        ariaLabel: `Skip ${task.label}`,
                        icon: <FastForward className="h-4 w-4" aria-hidden="true" />,
                        tone: 'warning',
                        onClick: () => onRequestSkip(occ),
                      },
                    ]}
                  >
                    {({ isTrailingOpen, toggleTrailing, swipeEnabled }) => (
                      <div className="rs-task-row flex flex-wrap items-center justify-between gap-3 bg-[var(--rs-surface)] px-4 py-3 transition-colors sm:px-5">
                        <div className="flex min-w-0 flex-1 items-start gap-3">
                          <CategoryCircle
                            classMeta={cls}
                            classCode={task.classCode}
                            size="md"
                            className="mt-0.5"
                          />
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id, occ.occurrenceId)}
                              className="rs-card-trigger rs-card-title block max-w-full cursor-pointer truncate text-left text-base font-semibold text-[var(--rs-ink)]"
                            >
                              {task.label}
                            </button>
                            <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                              <CategoryBadge
                                classMeta={cls}
                                classCode={task.classCode}
                                size="xs"
                                hideDot
                              />
                              <span className="font-medium text-[var(--rs-danger-ink)]">
                                Was due {formatShortDate(occ.scheduledDate)}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleComplete(occ)}
                            className="rs-btn-done inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Done
                          </button>
                          {swipeEnabled ? (
                            <button
                              type="button"
                              onClick={toggleTrailing}
                              aria-label={`More actions for ${task.label}`}
                              aria-expanded={isTrailingOpen}
                              className="rs-btn-secondary inline-flex min-h-9 min-w-9 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5"
                            >
                              <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenMoveModal(occ)}
                                title={`Move ${task.label}`}
                                aria-label={`Move ${task.id} from ${occ.scheduledDate}`}
                                className="rs-btn-secondary inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                              >
                                <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                Move
                              </button>
                              <button
                                type="button"
                                onClick={() => onRequestSkip(occ)}
                                className="inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-2.5 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                              >
                                <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                Skip
                              </button>
                            </>
                          )}
                        </div>
                      </div>
                    )}
                  </SwipeActionRow>
                </li>
              );
            })}
          </ul>

          {overdueOccurrences.length > 5 && (
            <div className="flex justify-end border-t border-[var(--rs-warning-border)] px-4 py-2 sm:px-5">
              <button
                type="button"
                onClick={onOpenPastDue}
                className="min-h-8 cursor-pointer rounded-lg px-2.5 py-1 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
              >
                View all {overdueOccurrences.length} overdue
              </button>
            </div>
          )}
        </section>
      )}

      {/* Scheduled Tasks */}
      <section aria-label="Today's scheduled tasks" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
          <h3 className="text-xs font-semibold tracking-wide text-[var(--rs-ink-muted)] uppercase">
            Scheduled ({todayActiveCount}
            {todaySkippedCount > 0 ? ` · ${todaySkippedCount} skipped` : ''})
          </h3>
          {todayOccurrences.some((o) => o.status !== 'skipped') && (
            <span className="text-[11px] font-medium text-[var(--rs-ink-muted)] sm:hidden">
              Swipe → done · ← move/skip
            </span>
          )}
        </div>

        {todayOccurrences.length === 0 ? (
          <div className="rs-panel flex flex-col items-center rounded-2xl border-dashed border-[var(--rs-border-strong)] p-10 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </span>
            <p className="mt-3 text-base font-semibold text-[var(--rs-ink)]">
              All clear
            </p>
            <p className="mt-1 max-w-sm text-xs text-[var(--rs-ink-muted)]">
              Nothing due on {formatShortDate(todayIso)}. Check upcoming items below or
              open Plan to adjust your week.
            </p>
            {onOpenPlan && (
              <button
                type="button"
                onClick={() => onOpenPlan('week')}
                className="rs-btn-secondary mt-4 inline-flex min-h-9 cursor-pointer items-center rounded-lg px-3.5 py-1.5 text-xs font-semibold"
              >
                Open Week in Plan
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-2.5">
            {([
              ['pending', todayPendingOccurrences],
              ['completed', todayCompletedOccurrences],
              ['skipped', todaySkippedOccurrences],
            ] as const).map(([groupKey, groupOccs]) =>
              groupOccs.length === 0 ? null : (
                <div key={groupKey} className="space-y-2.5">
                  {groupOccs.map((occ) => {
                    const task = taskMap.get(occ.taskId);
                    if (!task) return null;
                    const cls = classMap.get(task.classCode);
                    const isCompleted = occ.status === 'completed';
                    const isSkipped = occ.status === 'skipped';
                    const attention = taskAttentionMap?.get(task.id);

                    return (
                      <SwipeActionRow
                        key={occ.occurrenceId}
                        enabled={isMobile && !isSkipped}
                        className="rounded-xl"
                        leadingAction={
                          isCompleted
                            ? {
                                label: 'Undo',
                                tone: 'accent',
                                icon: <RotateCcw className="h-4 w-4" aria-hidden="true" />,
                                onCommit: () => onToggleComplete(occ),
                                dismissOnCommit: false,
                              }
                            : {
                                label: 'Done',
                                tone: 'success',
                                icon: <CheckCircle2 className="h-4 w-4" aria-hidden="true" />,
                                onCommit: () => onToggleComplete(occ),
                                dismissOnCommit: false,
                              }
                        }
                        trailingActions={
                          !isCompleted && !isSkipped
                            ? [
                                {
                                  id: 'move',
                                  label: 'Move',
                                  ariaLabel: `Move ${task.label}`,
                                  icon: <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />,
                                  tone: 'accent',
                                  onClick: () => onOpenMoveModal(occ),
                                },
                                {
                                  id: 'skip',
                                  label: 'Skip',
                                  ariaLabel: `Skip ${task.label}`,
                                  icon: <FastForward className="h-4 w-4" aria-hidden="true" />,
                                  tone: 'warning',
                                  onClick: () => onRequestSkip(occ),
                                },
                              ]
                            : undefined
                        }
                      >
                        {({ isTrailingOpen, toggleTrailing, swipeEnabled }) => (
                          <article
                            data-status={occ.status}
                            className={`rs-task-card rs-surface-card flex flex-col gap-3 rounded-xl border p-4 transition-colors sm:flex-row sm:items-start sm:justify-between ${
                              isCompleted
                                ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                                : isSkipped
                                  ? 'border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] opacity-80'
                                  : 'border-[var(--rs-border)] bg-[var(--rs-surface)] shadow-[var(--rs-shadow-xs)]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-start gap-3">
                                <CategoryCircle
                                  classMeta={cls}
                                  classCode={task.classCode}
                                  size="lg"
                                  status={occ.status}
                                  className="mt-0.5"
                                />
                                <div className="min-w-0 flex-1">
                                  <button
                                    type="button"
                                    onClick={() => onSelectTask(task.id, occ.occurrenceId)}
                                    title={`View details & history for ${task.label}`}
                                    className={`rs-card-trigger rs-card-title block max-w-full cursor-pointer text-left text-lg font-semibold leading-snug tracking-[-0.015em] ${
                                      isCompleted
                                        ? 'text-[var(--rs-success-ink)] line-through'
                                        : isSkipped
                                          ? 'text-[var(--rs-ink-muted)] line-through'
                                          : 'text-[var(--rs-ink)]'
                                    }`}
                                  >
                                    {task.label}
                                  </button>
                                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                    <CategoryBadge classMeta={cls} classCode={task.classCode} hideDot />
                                    <span className="tabular-nums rounded-full border border-[var(--rs-border)] bg-[var(--rs-surface)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--rs-ink-secondary)]">
                                      {formatCadenceLabel(
                                        task.cadenceType,
                                        task.intervalDays,
                                        task.nthWeekdayRule,
                                        task.recurrenceMode,
                                      )}{' '}
                                      · {task.effortWeight} pt{task.effortWeight === 1 ? '' : 's'}
                                    </span>
                                    {attention?.isAtRisk && (
                                      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--rs-danger-ink)]">
                                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                        {attention.consecutiveMisses}× missed
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>

                              {task.checklist && task.checklist.length > 0 && !isSkipped && (
                                <ul className="mt-3 ml-[3.25rem] divide-y divide-[var(--rs-border)] border-t border-[var(--rs-border)] pt-1.5">
                                  {task.checklist.map((step) => {
                                    const checked = (occ.completedChecklistIds ?? []).includes(step.id);
                                    return (
                                      <li key={step.id}>
                                        <label className="flex min-h-9 cursor-pointer select-none touch-manipulation items-center gap-2.5 rounded-md px-1 py-1.5 text-xs text-[var(--rs-ink-secondary)] hover:text-[var(--rs-ink)]">
                                          <input
                                            type="checkbox"
                                            checked={checked}
                                            disabled={!onToggleChecklistItem}
                                            onChange={() => onToggleChecklistItem?.(occ, step.id)}
                                            className="h-4 w-4 shrink-0 rounded border-[var(--rs-border-strong)]"
                                          />
                                          <span
                                            className={
                                              checked ? 'text-[var(--rs-ink-muted)] line-through' : ''
                                            }
                                          >
                                            {step.text}
                                          </span>
                                        </label>
                                      </li>
                                    );
                                  })}
                                </ul>
                              )}

                              {occ.note && (
                                <p className="mt-2 ml-[3.25rem] inline-flex items-center gap-1.5 text-xs text-[var(--rs-ink-secondary)]">
                                  <StickyNote
                                    className="h-3.5 w-3.5 shrink-0 text-[var(--rs-accent-text)]"
                                    aria-hidden="true"
                                  />
                                  <span>{occ.note}</span>
                                </p>
                              )}
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5 pl-[3.25rem] sm:pl-0">
                              {!isSkipped && (
                                <button
                                  type="button"
                                  onClick={() => onToggleComplete(occ)}
                                  className={`inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                                    isCompleted
                                      ? 'border border-[var(--rs-success-border)] bg-[var(--rs-surface)] text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]'
                                      : 'rs-btn-done'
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
                                swipeEnabled ? (
                                  <button
                                    type="button"
                                    onClick={toggleTrailing}
                                    aria-label={`More actions for ${task.label}`}
                                    aria-expanded={isTrailingOpen}
                                    className="rs-btn-secondary inline-flex min-h-10 min-w-10 cursor-pointer items-center justify-center rounded-lg px-2 py-1.5"
                                  >
                                    <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => onOpenMoveModal(occ)}
                                      title={`Move ${task.label}`}
                                      aria-label={`Move ${task.id} from ${occ.scheduledDate}`}
                                      className="rs-btn-secondary inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                                    >
                                      <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                      Move
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => onRequestSkip(occ)}
                                      className="inline-flex min-h-10 cursor-pointer items-center gap-1 rounded-lg border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-3 py-1.5 text-xs font-semibold text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]"
                                    >
                                      <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                      Skip
                                    </button>
                                  </>
                                )
                              )}
                            </div>
                          </article>
                        )}
                      </SwipeActionRow>
                    );
                  })}
                </div>
              ),
            )}
          </div>
        )}
      </section>

      {/* Next 3 Days Preview */}
      {upNextOccurrences.length > 0 && (
        <section
          aria-label="Coming up in the next 3 days"
          className="rs-panel rs-surface-card rounded-2xl p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
            <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--rs-ink-muted)] uppercase">
              <CalendarClock className="h-4 w-4 text-[var(--rs-accent-text)]" aria-hidden="true" />
              <span>Next 3 days</span>
            </h3>
            {onOpenPlan && (
              <button
                type="button"
                onClick={() => onOpenPlan('week')}
                className="min-h-8 cursor-pointer rounded-md px-2 py-1 text-xs font-semibold text-[var(--rs-accent-text)] hover:bg-[var(--rs-accent-soft)]"
              >
                Plan week →
              </button>
            )}
          </div>
          <ul className="divide-y divide-[var(--rs-border)] border-t border-[var(--rs-border)]">
            {upNextOccurrences.map((occ) => {
              const task = taskMap.get(occ.taskId);
              if (!task) return null;
              const cls = classMap.get(task.classCode);
              return (
                <li
                  key={occ.occurrenceId}
                  className="rs-task-row -mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 text-sm transition-colors"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <CategoryCircle
                      classMeta={cls}
                      classCode={task.classCode}
                      size="sm"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectTask(task.id, occ.occurrenceId)}
                      className="rs-card-trigger rs-card-title min-w-0 truncate cursor-pointer text-left text-base font-semibold text-[var(--rs-ink)]"
                    >
                      {task.label}
                    </button>
                    <CategoryBadge
                      classMeta={cls}
                      classCode={task.classCode}
                      size="xs"
                      hideDot
                      className="hidden shrink-0 sm:inline-flex"
                    />
                  </div>
                  <span className="tabular-nums inline-flex shrink-0 items-center gap-1 text-xs font-medium text-[var(--rs-ink-muted)]">
                    {formatShortDate(occ.scheduledDate)}
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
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
