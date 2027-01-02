import React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  FastForward,
  Lock,
  LockOpen,
  RotateCcw,
  ShieldAlert,
  StickyNote,
} from 'lucide-react';
import type {
  ClassMetadata,
  MoveValidation,
  ScheduleSettings,
  TaskDefinition,
  TaskOccurrence,
} from '../types/schedule';
import { formatCadenceLabel } from '../data/seedData';
import { isFourWeekOrMonthly, validateMove } from '../engine/scheduler';
import { formatShortDate, formatWeekdayShort, getTodayISO, getWeekDates } from '../utils/dates';
import { getLoadVisual } from '../utils/loadGradient';
import type { TaskAttention } from '../utils/taskAttention';
import { isDateInBlackout } from '../utils/weekdayRules';
import { CategoryBadge, CategoryCircle } from './CategoryBadge';
import { EffortGauge } from './EffortGauge';

interface WeeklyCalendarProps {
  weekStart: string;
  occurrences: TaskOccurrence[];
  allOccurrences: TaskOccurrence[];
  tasks: TaskDefinition[];
  classes: ClassMetadata[];
  settings: ScheduleSettings;
  todayIso?: string;
  taskAttentionMap?: Map<string, TaskAttention>;
  scrollToTodaySignal?: number;
  interactive?: boolean;
  onToggleComplete?: (occurrence: TaskOccurrence) => void;
  onRequestSkip?: (occurrence: TaskOccurrence) => void;
  onTogglePin?: (occurrence: TaskOccurrence) => void;
  onOpenMoveModal?: (occurrence: TaskOccurrence) => void;
  onDropMove?: (occurrenceId: string, targetDate: string) => void;
  onSelectTask?: (taskId: string, occurrenceId?: string) => void;
}

export const WeeklyCalendar: React.FC<WeeklyCalendarProps> = ({
  weekStart,
  occurrences,
  allOccurrences,
  tasks,
  classes,
  settings,
  todayIso,
  taskAttentionMap,
  scrollToTodaySignal = 0,
  interactive = true,
  onToggleComplete,
  onRequestSkip,
  onTogglePin,
  onOpenMoveModal,
  onDropMove,
  onSelectTask,
}) => {
  const [draggingId, setDraggingId] = React.useState<string | null>(null);
  const [dragOverDate, setDragOverDate] = React.useState<string | null>(null);
  const todayCardRef = React.useRef<HTMLDivElement | null>(null);
  const lastHandledSignalRef = React.useRef(scrollToTodaySignal);

  const today = todayIso ?? getTodayISO();
  const weekDates = React.useMemo(() => getWeekDates(weekStart), [weekStart]);

  React.useEffect(() => {
    if (!interactive) return;
    if (scrollToTodaySignal <= lastHandledSignalRef.current) return;
    lastHandledSignalRef.current = scrollToTodaySignal;
    if (typeof window === 'undefined' || window.innerWidth >= 768) return;
    if (!weekDates.includes(today) || !todayCardRef.current) return;
    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    todayCardRef.current.scrollIntoView({
      block: 'start',
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }, [interactive, today, weekDates, scrollToTodaySignal]);
  const taskMap = React.useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const classMap = React.useMemo(
    () => new Map(classes.map((c) => [c.classCode, c])),
    [classes],
  );

  const draggingOcc = React.useMemo(
    () =>
      interactive ? allOccurrences.find((o) => o.occurrenceId === draggingId) ?? null : null,
    [interactive, allOccurrences, draggingId],
  );

  const visibleByDay = React.useMemo(() => {
    const map = new Map<string, TaskOccurrence[]>();
    for (const d of weekDates) map.set(d, []);
    for (const occ of occurrences) {
      const list = map.get(occ.scheduledDate);
      if (list) list.push(occ);
    }
    return map;
  }, [occurrences, weekDates]);

  const fullDayStats = React.useMemo(() => {
    const map = new Map<string, { count: number; points: number; hasFourWeek: boolean }>();
    for (const d of weekDates) map.set(d, { count: 0, points: 0, hasFourWeek: false });
    for (const occ of allOccurrences) {
      const stats = map.get(occ.scheduledDate);
      if (!stats || occ.status === 'skipped') continue;
      const t = taskMap.get(occ.taskId);
      if (!t) continue;
      stats.count += 1;
      stats.points += t.effortWeight;
      if (isFourWeekOrMonthly(t)) stats.hasFourWeek = true;
    }
    return map;
  }, [allOccurrences, taskMap, weekDates]);

  const dragValidationByDate = React.useMemo(() => {
    const map = new Map<string, MoveValidation>();
    if (!interactive || !draggingOcc) return map;
    for (const d of weekDates) {
      if (d === draggingOcc.scheduledDate) continue;
      map.set(d, validateMove(draggingOcc, d, tasks, allOccurrences, settings, today));
    }
    return map;
  }, [interactive, draggingOcc, weekDates, tasks, allOccurrences, settings, today]);

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-7">
      {weekDates.map((dateIso) => {
        const dayOccs = visibleByDay.get(dateIso) ?? [];
        const stats = fullDayStats.get(dateIso) ?? {
          count: 0,
          points: 0,
          hasFourWeek: false,
        };
        const loadVisual = getLoadVisual(stats.points, settings.dailyCapacityPoints);
        const isToday = dateIso === today;
        const dropInfo = dragValidationByDate.get(dateIso);
        const isDragOver = interactive && dragOverDate === dateIso;

        let dropZoneClass = 'border-[var(--rs-border)] bg-[var(--rs-surface)]';
        if (interactive && draggingOcc && dateIso !== draggingOcc.scheduledDate && dropInfo) {
          if (isDragOver) {
            if (dropInfo.severity === 'error') {
              dropZoneClass =
                'border-[var(--rs-danger-solid)] bg-[var(--rs-danger-bg)] ring-2 ring-[var(--rs-danger-solid)]';
            } else if (dropInfo.severity === 'warning') {
              dropZoneClass =
                'border-[var(--rs-warning-solid)] bg-[var(--rs-warning-bg)] ring-2 ring-[var(--rs-warning-solid)]';
            } else {
              dropZoneClass =
                'border-[var(--rs-success-solid)] bg-[var(--rs-success-bg)] ring-2 ring-[var(--rs-success-solid)]';
            }
          } else if (dropInfo.severity === 'optimal') {
            dropZoneClass = 'border-[var(--rs-success-border)] bg-[var(--rs-surface)]';
          } else if (dropInfo.severity === 'error') {
            dropZoneClass = 'border-[var(--rs-danger-border)] bg-[var(--rs-surface)]';
          }
        }

        const blackout = isDateInBlackout(dateIso, settings.blackoutWindows);

        return (
          <div
            key={dateIso}
            ref={interactive && isToday ? todayCardRef : undefined}
            onDragOver={
              interactive && onDropMove
                ? (e) => {
                    if (!draggingOcc || draggingOcc.scheduledDate === dateIso) return;
                    e.preventDefault();
                    if (dragOverDate !== dateIso) setDragOverDate(dateIso);
                  }
                : undefined
            }
            onDragLeave={
              interactive && onDropMove
                ? (e) => {
                    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
                    if (dragOverDate === dateIso) setDragOverDate(null);
                  }
                : undefined
            }
            onDrop={
              interactive && onDropMove
                ? (e) => {
                    e.preventDefault();
                    const occId = e.dataTransfer.getData('text/plain') || draggingId;
                    setDragOverDate(null);
                    setDraggingId(null);
                    if (occId) onDropMove(occId, dateIso);
                  }
                : undefined
            }
            className={`rs-surface-card relative flex min-h-[260px] scroll-mt-28 flex-col overflow-hidden rounded-xl border transition-colors duration-150 ${dropZoneClass} ${
              isToday ? 'ring-2 ring-inset ring-[var(--rs-accent)]' : ''
            }`}
          >
            {/* Day Column Header */}
            <div
              className="border-b border-[var(--rs-border)] p-2.5"
              style={{
                backgroundColor: isToday
                  ? 'var(--rs-accent-soft)'
                  : stats.points > 0
                    ? loadVisual.headerGradient
                    : 'var(--rs-surface-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-1">
                <div className="flex items-center gap-1.5">
                  <span
                    data-weekday={interactive ? 'true' : undefined}
                    className={`text-xs font-semibold uppercase tracking-wide ${
                      isToday ? 'text-[var(--rs-accent-soft-ink)]' : 'text-[var(--rs-ink-secondary)]'
                    }`}
                  >
                    {formatWeekdayShort(dateIso)}
                  </span>
                  <span
                    className={`tabular-nums text-xs font-semibold ${
                      isToday ? 'text-[var(--rs-accent-soft-ink)]' : 'text-[var(--rs-ink)]'
                    }`}
                  >
                    {formatShortDate(dateIso)}
                  </span>
                </div>
                {isToday && (
                  <span className="rounded-full bg-[var(--rs-accent)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-accent-ink)]">
                    Today
                  </span>
                )}
              </div>

              <div className="mt-2">
                <EffortGauge
                  points={stats.points}
                  capacity={settings.dailyCapacityPoints}
                  label={`${formatShortDate(dateIso)} effort`}
                  size="sm"
                  maxSegments={8}
                  interactive={interactive}
                />
              </div>

              <div className="mt-2 flex items-center justify-between gap-1">
                <span
                  className={`tabular-nums text-[0.6875rem] font-medium ${
                    isToday ? 'text-[var(--rs-accent-soft-ink)]' : 'text-[var(--rs-ink-secondary)]'
                  }`}
                >
                  {stats.count} {stats.count === 1 ? 'task' : 'tasks'} · {stats.points} pts
                </span>
                <span
                  className={`rounded border px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none ${loadVisual.badgeBg} ${loadVisual.badgeText} ${loadVisual.badgeBorder}`}
                >
                  {loadVisual.label}
                </span>
              </div>

              {blackout && (
                <div className="mt-1.5 truncate rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[0.6875rem] font-medium text-[var(--rs-info-ink)]">
                  Away · {blackout.label}
                </div>
              )}
            </div>

            {/* Day Task Items */}
            <div className="relative flex flex-1 flex-col gap-2 p-2">
              {isDragOver && dropInfo && (
                <div
                  role="status"
                  className={`pointer-events-none absolute inset-x-1.5 top-1.5 z-20 rounded-md border px-2 py-1.5 text-[0.6875rem] font-medium shadow-[var(--rs-shadow-sm)] ${
                    dropInfo.severity === 'error'
                      ? 'border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] text-[var(--rs-danger-ink)]'
                      : dropInfo.severity === 'warning'
                        ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                        : 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] text-[var(--rs-success-ink)]'
                  }`}
                >
                  <div className="flex items-start gap-1">
                    {dropInfo.severity === 'error' ? (
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : dropInfo.severity === 'warning' ? (
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    ) : (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    )}
                    <span>{dropInfo.reasons[0]}</span>
                  </div>
                </div>
              )}

              {dayOccs.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-[var(--rs-border)] p-3 text-center text-xs text-[var(--rs-ink-muted)]">
                  No tasks scheduled
                </div>
              ) : (
                dayOccs.map((occ) => {
                  const task = taskMap.get(occ.taskId);
                  if (!task) return null;
                  const cls = classMap.get(task.classCode);
                  const isCompleted = occ.status === 'completed';
                  const isSkipped = occ.status === 'skipped';
                  const isOverdue = occ.status === 'pending' && occ.scheduledDate < today;
                  const isFuture = occ.scheduledDate > today;
                  const attention = taskAttentionMap?.get(task.id);
                  const is4W = isFourWeekOrMonthly(task);

                  return (
                    <article
                      key={occ.occurrenceId}
                      data-status={interactive ? occ.status : undefined}
                      draggable={interactive && !isCompleted && !isSkipped}
                      onDragStart={
                        interactive
                          ? (e) => {
                              e.dataTransfer.setData('text/plain', occ.occurrenceId);
                              e.dataTransfer.effectAllowed = 'move';
                              setDraggingId(occ.occurrenceId);
                            }
                          : undefined
                      }
                      onDragEnd={
                        interactive
                          ? () => {
                              setDraggingId(null);
                              setDragOverDate(null);
                            }
                          : undefined
                      }
                      className={`rs-task-card rs-week-card group overflow-hidden rounded-lg border p-2.5 transition-colors duration-150 ${
                        isCompleted
                          ? 'border-[var(--rs-success-border)] bg-[var(--rs-success-bg)]'
                          : isSkipped
                            ? 'border-dashed border-[var(--rs-border-strong)] bg-[var(--rs-surface-subtle)] opacity-80'
                            : interactive
                              ? 'cursor-grab border-[var(--rs-border)] bg-[var(--rs-surface)] active:cursor-grabbing'
                              : 'border-[var(--rs-border)] bg-[var(--rs-surface)]'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <CategoryCircle
                          classMeta={cls}
                          classCode={task.classCode}
                          size="md"
                          status={occ.status}
                          className="rs-week-avatar mt-0.5"
                        />
                        <div className="min-w-0 flex-1">
                          {interactive && onSelectTask ? (
                            <button
                              type="button"
                              onClick={() => onSelectTask(task.id, occ.occurrenceId)}
                              className={`rs-card-trigger rs-card-title rs-week-title line-clamp-2 max-w-full cursor-pointer text-left font-semibold leading-snug ${
                                isCompleted
                                  ? 'text-[var(--rs-success-ink)] line-through'
                                  : isSkipped
                                    ? 'text-[var(--rs-ink-muted)] line-through'
                                    : 'text-[var(--rs-ink)]'
                              }`}
                              title={`View history for ${task.label} (${task.id})`}
                              aria-label={`View history for ${task.label} (${task.id})`}
                            >
                              {task.label}
                            </button>
                          ) : (
                            <p
                              className={`rs-week-title line-clamp-2 font-semibold leading-snug ${
                                isCompleted
                                  ? 'text-[var(--rs-success-ink)] line-through'
                                  : isSkipped
                                    ? 'text-[var(--rs-ink-muted)] line-through'
                                    : 'text-[var(--rs-ink)]'
                              }`}
                              title={task.label}
                            >
                              {task.label}
                            </p>
                          )}

                          <div className="mt-1.5 flex flex-wrap items-center gap-1">
                            <CategoryBadge
                              classMeta={cls}
                              classCode={task.classCode}
                              size="xs"
                              hideDot
                            />
                            {is4W && (
                              <span className="rounded border border-[var(--rs-periodic-border)] bg-[var(--rs-periodic-bg)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-periodic-ink)]">
                                4W
                              </span>
                            )}
                            {task.recurrenceMode === 'floating' && (
                              <span
                                className="rounded border border-[var(--rs-info-border)] bg-[var(--rs-info-bg)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-info-ink)]"
                                title="Floating recurrence — shifts from actual completion date"
                              >
                                Float
                              </span>
                            )}
                            {task.checklist && task.checklist.length > 0 && (
                              <span
                                className="tabular-nums rounded border border-[var(--rs-border)] bg-[var(--rs-surface-subtle)] px-1.5 py-0.5 text-[0.6875rem] font-medium leading-none text-[var(--rs-ink-secondary)]"
                                title="Checklist progress"
                              >
                                {(occ.completedChecklistIds ?? []).filter((id) =>
                                  task.checklist!.some((s) => s.id === id),
                                ).length}
                                /{task.checklist.length}
                              </span>
                            )}
                            {occ.isPinned && (
                              <span
                                className="inline-flex items-center rounded border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-1 py-0.5 text-[0.6875rem] font-medium leading-none text-[var(--rs-warning-ink)]"
                                title="Pinned to this date"
                              >
                                <Lock className="h-3 w-3" aria-hidden="true" />
                              </span>
                            )}
                            {isOverdue && (
                              <span
                                className="rounded border border-[var(--rs-danger-border)] bg-[var(--rs-danger-bg)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-danger-ink)]"
                                title="Past-due pending task"
                              >
                                Overdue
                              </span>
                            )}
                            {occ.status === 'pending' && attention?.isAtRisk && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded border border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] px-1.5 py-0.5 text-[0.6875rem] font-semibold leading-none text-[var(--rs-warning-ink)]"
                                title={`Missed or skipped ${attention.consecutiveMisses} times in a row`}
                              >
                                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                                {attention.consecutiveMisses}×
                              </span>
                            )}
                          </div>

                          <p className="mt-1.5 text-xs text-[var(--rs-ink-muted)]">
                            {formatCadenceLabel(task.cadenceType, task.intervalDays)} ·{' '}
                            <span className="tabular-nums">{task.effortWeight} pt</span>
                          </p>
                          {occ.note && (
                            <p
                              title={occ.note}
                              className="mt-1 flex items-center gap-1 truncate text-[0.6875rem] font-medium text-[var(--rs-accent-text)]"
                            >
                              <StickyNote className="h-3 w-3 shrink-0" aria-hidden="true" />
                              <span className="truncate">{occ.note}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {isCompleted && (
                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--rs-success-border)] pt-2 text-xs font-medium text-[var(--rs-success-ink)]">
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Done
                          </span>
                          {interactive && onToggleComplete ? (
                            <button
                              type="button"
                              onClick={() => onToggleComplete(occ)}
                              className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded px-2 py-0.5 text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)]"
                              title="Reopen task"
                              aria-label={`Undo ${task.label} on ${dateIso}`}
                            >
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Undo
                            </button>
                          ) : (
                            <span className="inline-flex min-h-8 items-center gap-1 rounded px-2 py-0.5 text-[var(--rs-success-ink)]">
                              <RotateCcw className="h-3 w-3" aria-hidden="true" />
                              Undo
                            </span>
                          )}
                        </div>
                      )}

                      {isSkipped && (
                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--rs-border)] pt-2 text-xs font-medium text-[var(--rs-ink-muted)]">
                          <span>Skipped</span>
                          <span>Logged</span>
                        </div>
                      )}

                      {occ.status === 'pending' && (
                        <div className="mt-2.5 flex min-w-0 flex-wrap items-center justify-between gap-1 border-t border-[var(--rs-border)] pt-2">
                          {isFuture ? (
                            <>
                              {interactive && onOpenMoveModal ? (
                                <button
                                  type="button"
                                  onClick={() => onOpenMoveModal(occ)}
                                  className="rs-btn-secondary inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold sm:min-h-9"
                                  title="Move task to another date"
                                  aria-label={`Move ${task.label} from ${dateIso}`}
                                >
                                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Move</span>
                                </button>
                              ) : (
                                <span className="rs-btn-secondary inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-semibold sm:min-h-9">
                                  <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Move</span>
                                </span>
                              )}

                              {interactive && onTogglePin ? (
                                <button
                                  type="button"
                                  onClick={() => onTogglePin(occ)}
                                  className={`inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold sm:min-h-9 ${
                                    occ.isPinned
                                      ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)] hover:bg-[var(--rs-warning-hover)]'
                                      : 'border-transparent text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)]'
                                  }`}
                                  title={
                                    occ.isPinned
                                      ? 'Unpin from date (allow rebalancing)'
                                      : 'Pin to date (freeze during rebalancing)'
                                  }
                                  aria-label={`${occ.isPinned ? 'Unpin' : 'Pin'} ${task.label} on ${dateIso}`}
                                >
                                  {occ.isPinned ? (
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span className="rs-week-action-label">
                                    {occ.isPinned ? 'Pinned' : 'Pin'}
                                  </span>
                                </button>
                              ) : (
                                <span
                                  className={`inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold sm:min-h-9 ${
                                    occ.isPinned
                                      ? 'border-[var(--rs-warning-border)] bg-[var(--rs-warning-bg)] text-[var(--rs-warning-ink)]'
                                      : 'border-transparent text-[var(--rs-ink-secondary)]'
                                  }`}
                                >
                                  {occ.isPinned ? (
                                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                                  ) : (
                                    <LockOpen className="h-3.5 w-3.5" aria-hidden="true" />
                                  )}
                                  <span className="rs-week-action-label">
                                    {occ.isPinned ? 'Pinned' : 'Pin'}
                                  </span>
                                </span>
                              )}
                            </>
                          ) : (
                            <>
                              {interactive && onToggleComplete ? (
                                <button
                                  type="button"
                                  onClick={() => onToggleComplete(occ)}
                                  className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2 py-1 text-xs font-semibold text-[var(--rs-success-ink)] hover:bg-[var(--rs-success-hover)] sm:min-h-9"
                                  title="Mark done"
                                  aria-label={`Mark ${task.label} done on ${dateIso}`}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Done</span>
                                </button>
                              ) : (
                                <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md border border-[var(--rs-success-border)] bg-[var(--rs-success-bg)] px-2 py-1 text-xs font-semibold text-[var(--rs-success-ink)] sm:min-h-9">
                                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Done</span>
                                </span>
                              )}

                              <div className="flex flex-wrap items-center gap-1">
                                {interactive && onOpenMoveModal ? (
                                  <button
                                    type="button"
                                    onClick={() => onOpenMoveModal(occ)}
                                    className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-surface-subtle)] hover:text-[var(--rs-ink)] sm:min-h-9"
                                    title="Move task to another date"
                                    aria-label={`Move ${task.label} from ${dateIso}`}
                                  >
                                    <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="rs-week-action-label">Move</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] sm:min-h-9">
                                    <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="rs-week-action-label">Move</span>
                                  </span>
                                )}

                                {interactive && onRequestSkip ? (
                                  <button
                                    type="button"
                                    onClick={() => onRequestSkip(occ)}
                                    className="inline-flex min-h-8 shrink-0 cursor-pointer items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] hover:bg-[var(--rs-warning-bg)] hover:text-[var(--rs-warning-ink)] sm:min-h-9"
                                    title="Skip this task and adjust the schedule"
                                    aria-label={`Skip ${task.label} on ${dateIso}`}
                                  >
                                    <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="rs-week-action-label">Skip</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex min-h-8 shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-semibold text-[var(--rs-ink-secondary)] sm:min-h-9">
                                    <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span className="rs-week-action-label">Skip</span>
                                  </span>
                                )}
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
